import { BadRequestException, ConflictException, Inject, Injectable, Logger, NotFoundException, OnModuleInit, UnprocessableEntityException } from '@nestjs/common';
import { DAILY_LIMIT, MANUAL_STATUSES, QUEUES, submitPayloadSchema, submitResultSchema, type ApplicationStatus, type SubmissionsToday, type SubmitPayload } from '@autoapply/shared';
import { and, asc, desc, eq, lt, sql } from 'drizzle-orm';
import { PgBoss } from 'pg-boss';
import { finalValues } from '../applications/review';
import { AutomationService } from '../automation/automation.service';
import { DB, type Db } from '../db/db';
import { appEvent, notify } from '../notifications/notify';
import { applications, jobs, resumeVersions, reviewItems, submissionAttempts, submissionDays, tailoredResumes } from '../db/schema';
import { atsOf } from '../forms/ats';
import { readStoredFile } from '../resumes/storage';
import { BOSS } from '../queue/queue.module';
import { renderPdf } from '../tailor/render-pdf';
import { canReserve, quotaDay, slotsUsed } from './quota';

type Tx = Parameters<Parameters<Db['transaction']>[0]>[0];
/** Worker must start within this; the sweep gives up later (STALE) so a late start can never race it. */
const START_WITHIN_MS = 10 * 60_000;
export const AUTO_SUBMIT_EVERY_MIN = 10;
const STALE_MS = 60 * 60_000; // > worker worst case: 5 page + 10 form + fills + 10 handoff
/** Statuses where the form must not change (ADR 0008 consequence). */
export const LOCKED: ApplicationStatus[] = ['submitting', 'submitted', 'uncertain', ...MANUAL_STATUSES];

/**
 * Phase 8 (PRD §5.10–5.11, ADR 0009). The only place slots are reserved, released, or counted.
 * Worker = browser only; it reports back via `application.result`.
 */
@Injectable()
export class SubmitService implements OnModuleInit {
  private readonly log = new Logger(SubmitService.name);
  /** last time each user's extension asked for work (heartbeat for the activity panel; in memory) */
  readonly extensionSeen = new Map<string, Date>();

  constructor(
    @Inject(DB) private readonly db: Db,
    @Inject(BOSS) private readonly boss: PgBoss,
    private readonly automation: AutomationService,
  ) {}

  async onModuleInit() {
    await this.boss.work(QUEUES.applicationResult, { batchSize: 1 }, async ([job]) => this.onResult(job.data));
    await this.boss.work(QUEUES.applicationsSweep, async () => this.sweep());
    await this.boss.schedule(QUEUES.applicationsSweep, '*/5 * * * *');
    // Phase 9 opt-in auto-submit (ADR 0010): paused → not fetched at all
    await this.automation.work(QUEUES.applicationsAutoSubmit, {}, async () => this.autoSubmit());
    await this.boss.schedule(QUEUES.applicationsAutoSubmit, `*/${AUTO_SUBMIT_EVERY_MIN} * * * *`);
  }

  /** One `ready` application per tick, oldest first; never while another is in the browser (handoff needs the user). */
  async autoSubmit() {
    const st = await this.automation.state();
    if (!st.autoSubmit || st.paused) return { skipped: st.paused ? 'paused' : 'auto-submit off' };
    const [busy] = await this.db.select({ id: applications.id }).from(applications).where(eq(applications.status, 'submitting')).limit(1);
    if (busy) return { skipped: 'a submission is in progress' };
    const [next] = await this.db.select({ id: applications.id, userId: applications.userId }).from(applications).where(eq(applications.status, 'ready')).orderBy(asc(applications.updatedAt)).limit(1);
    if (!next) return { skipped: 'nothing ready' };
    try {
      return await this.submit(next.userId, next.id);
    } catch (e) {
      // limit reached / raced with the user: try again next tick, never a crash loop
      this.log.warn(`auto-submit ${next.id}: ${(e as Error).message}`);
      return { skipped: (e as Error).message };
    }
  }

  /** Reserve a slot and hand the application to the worker. Refuses unless `ready`/`needs_user` and under the limit. */
  async submit(userId: string, applicationId: string, limit = DAILY_LIMIT) {
    const [app] = await this.db
      .select({ jobId: applications.jobId, url: jobs.url, source: jobs.source })
      .from(applications)
      .innerJoin(jobs, eq(jobs.id, applications.jobId))
      .where(and(eq(applications.id, applicationId), eq(applications.userId, userId)));
    if (!app) throw new NotFoundException();
    if (await this.automation.isPaused()) throw new ConflictException('Automation is paused');
    const ref = atsOf(app);
    if (!ref) throw new UnprocessableEntityException('Auto apply supports Greenhouse and Ashby jobs only');
    // file work outside the transaction: no locks held while rendering
    const resume = await this.resume(userId, app.jobId);

    const day = quotaDay();
    const { attemptId, values, fields } = await this.db.transaction(async (tx) => {
      // Lock order everywhere: application row, then quota row.
      const [a] = await tx.select().from(applications).where(eq(applications.id, applicationId)).for('update');
      if (a.status !== 'ready' && a.status !== 'needs_user') throw new ConflictException(`Application is ${a.status}, not ready`);
      const items = await tx.select().from(reviewItems).where(eq(reviewItems.applicationId, applicationId));
      const d = await this.lockDay(tx, userId, day);
      if (!canReserve(d, limit)) throw new ConflictException(`Daily limit reached (${limit}/day)`);
      if (slotsUsed(d) + 1 >= limit) await notify(tx, userId, 'limit_reached', `Daily limit reached: ${limit} applications today (unconfirmed ones count until resolved)`, '/applications');
      await tx.update(submissionDays).set({ reserved: sql`${submissionDays.reserved} + 1` }).where(and(eq(submissionDays.userId, userId), eq(submissionDays.day, day)));
      await tx.update(applications).set({ status: 'submitting', updatedAt: new Date() }).where(eq(applications.id, applicationId));
      const [att] = await tx.insert(submissionAttempts).values({ userId, applicationId, day, resumeFilename: resume.filename }).returning({ id: submissionAttempts.id });
      await appEvent(tx, applicationId, 'submit_started', `Submitting with ${resume.filename}`);
      return { attemptId: att.id, values: finalValues(a.fields, items), fields: a.fields };
    });

    const payload: SubmitPayload = {
      attemptId,
      ats: ref.ats,
      applyUrl: ref.applyUrl,
      values,
      fields: fields.filter((f) => f.type !== 'hidden').map(({ name, label, type, required, options }) => ({ name, label, type, required, options })),
      resume,
      startBy: new Date(Date.now() + START_WITHIN_MS).toISOString(),
    };
    try {
      // payload holds the resume + answers (PII): drop it from pgboss.job an hour after it ran; the attempt row keeps the record
      await this.boss.send(QUEUES.applicationSubmit, payload, { singletonKey: applicationId, expireInSeconds: 20 * 60, retentionSeconds: 3600, deleteAfterSeconds: 3600 });
    } catch (e) {
      // nothing reached the browser: safe to release
      await this.onResult({ attemptId, outcome: 'needs_user', detail: `Could not queue: ${(e as Error).message}`, confirmation: null });
      throw e;
    }
    return { attemptId, status: 'submitting' as const };
  }

  /**
   * Chrome extension (ADR 0014) pulls the next submission. The queue job is completed on hand-off: from here the
   * attempt row is the record, and the result comes back through `report` (or the sweep makes it uncertain).
   */
  async claimNext(userId: string): Promise<SubmitPayload | null> {
    this.extensionSeen.set(userId, new Date());
    const [job] = await this.boss.fetch(QUEUES.applicationSubmit);
    if (!job) return null;
    await this.boss.complete(QUEUES.applicationSubmit, job.id);
    const parsed = submitPayloadSchema.safeParse(job.data);
    const attemptId = parsed.success ? parsed.data.attemptId : (job.data as { attemptId?: string })?.attemptId;
    if (!attemptId) return null;
    const stop = async (detail: string) => {
      await this.onResult({ attemptId, outcome: 'needs_user', detail, confirmation: null }).catch(() => {});
      return null;
    };
    if (!parsed.success) return stop('Invalid submit payload');
    const [att] = await this.db.select({ userId: submissionAttempts.userId }).from(submissionAttempts).where(eq(submissionAttempts.id, attemptId));
    if (att?.userId !== userId) return stop("Picked up by another account's extension; nothing was submitted. Submit again.");
    if (Date.now() > Date.parse(parsed.data.startBy)) return stop('Browser started too late; nothing was submitted. Submit again.');
    if (await this.automation.isPaused()) return stop('Automation paused; nothing was submitted. Submit again after resuming.');
    return parsed.data;
  }

  /** Extension result: only for the caller's own attempts. */
  async report(userId: string, raw: unknown) {
    const r = submitResultSchema.safeParse(raw);
    if (!r.success) throw new BadRequestException(r.error.issues);
    const [att] = await this.db.select({ userId: submissionAttempts.userId }).from(submissionAttempts).where(eq(submissionAttempts.id, r.data.attemptId));
    if (att?.userId !== userId) throw new NotFoundException();
    await this.onResult(r.data);
    return { ok: true };
  }

  /** Apply a worker result once per attempt (pg-boss may redeliver). */
  async onResult(raw: unknown) {
    const r = submitResultSchema.parse(raw);
    await this.db.transaction(async (tx) => {
      const [att0] = await tx.select().from(submissionAttempts).where(eq(submissionAttempts.id, r.attemptId));
      if (!att0) return;
      await tx.select({ id: applications.id }).from(applications).where(eq(applications.id, att0.applicationId)).for('update');
      const [att] = await tx.select().from(submissionAttempts).where(eq(submissionAttempts.id, r.attemptId)).for('update');
      if (att.status !== 'submitting') return; // already settled (duplicate delivery or sweep)
      const next = { verified: 'verified', needs_user: 'released', uncertain: 'uncertain' } as const;
      await this.settle(tx, att, next[r.outcome], r.detail, r.confirmation);
    });
    // browser is free: start the next ready one now instead of on the next */10 tick (ADR 0019)
    await this.boss.send(QUEUES.applicationsAutoSubmit, {});
  }

  /** Attempts with no result long after the worker's start deadline → uncertain (slot kept, never retried). */
  async sweep(now = new Date()) {
    const stale = await this.db
      .select({ id: submissionAttempts.id })
      .from(submissionAttempts)
      .where(and(eq(submissionAttempts.status, 'submitting'), lt(submissionAttempts.createdAt, new Date(now.getTime() - STALE_MS))));
    for (const { id } of stale) {
      await this.onResult({ attemptId: id, outcome: 'uncertain', detail: 'Worker never reported back — check whether it went through', confirmation: null });
      this.log.warn(`attempt ${id} stale → uncertain`);
    }
    return stale.length;
  }

  /**
   * User applied outside AutoApply: mark submitted so nothing ever sends it again (Invariant 2). Only before any attempt
   * is in flight; doesn't use a daily slot (the limit is on AutoApply's own submissions).
   */
  async markSubmitted(userId: string, jobId: string) {
    return this.db.transaction(async (tx) => {
      const [job] = await tx.select({ id: jobs.id }).from(jobs).where(and(eq(jobs.id, jobId), eq(jobs.userId, userId)));
      if (!job) throw new NotFoundException();
      // job with no application yet: create it as submitted so the pipeline never prepares it
      await tx.insert(applications).values({ userId, jobId, status: 'submitted', fields: [] }).onConflictDoNothing({ target: applications.jobId });
      const [a] = await tx.select().from(applications).where(eq(applications.jobId, jobId)).for('update');
      if (a.status !== 'submitted' && !(['needs_review', 'ready', 'needs_user'] as ApplicationStatus[]).includes(a.status)) throw new ConflictException(`Application is ${a.status}; it can't be marked submitted`);
      if (a.status !== 'submitted') await tx.update(applications).set({ status: 'submitted', updatedAt: new Date() }).where(eq(applications.id, a.id));
      await appEvent(tx, a.id, 'status', `${a.status === 'submitted' ? 'new' : a.status} → submitted (you applied yourself)`);
      return { status: 'submitted' as const };
    });
  }

  /** User settles an uncertain application: it went through (counts) or it didn't (slot released). */
  async resolve(userId: string, applicationId: string, body: unknown) {
    const submitted = (body as { submitted?: unknown })?.submitted;
    if (typeof submitted !== 'boolean') throw new BadRequestException('submitted: boolean required');
    await this.db.transaction(async (tx) => {
      const [a] = await tx.select().from(applications).where(and(eq(applications.id, applicationId), eq(applications.userId, userId))).for('update');
      if (!a) throw new NotFoundException();
      if (a.status !== 'uncertain') throw new ConflictException(`Application is ${a.status}, not uncertain`);
      const [att] = await tx
        .select()
        .from(submissionAttempts)
        .where(and(eq(submissionAttempts.applicationId, applicationId), eq(submissionAttempts.status, 'uncertain')))
        .orderBy(desc(submissionAttempts.createdAt))
        .limit(1)
        .for('update');
      await this.lockDay(tx, userId, att.day);
      const dayRow = and(eq(submissionDays.userId, userId), eq(submissionDays.day, att.day));
      await tx
        .update(submissionDays)
        .set(submitted ? { uncertain: sql`${submissionDays.uncertain} - 1`, submitted: sql`${submissionDays.submitted} + 1` } : { uncertain: sql`${submissionDays.uncertain} - 1` })
        .where(dayRow);
      await tx
        .update(submissionAttempts)
        .set({ status: submitted ? 'verified' : 'released', detail: `${att.detail ?? ''}\nResolved by user: ${submitted ? 'submitted' : 'not submitted'}`, finishedAt: new Date() })
        .where(eq(submissionAttempts.id, att.id));
      await tx.update(applications).set({ status: submitted ? 'submitted' : 'ready', updatedAt: new Date() }).where(eq(applications.id, applicationId));
      await appEvent(tx, applicationId, 'resolved', submitted ? 'You confirmed it was submitted' : 'You confirmed it was not submitted');
    });
    return { status: submitted ? 'submitted' : 'ready' };
  }

  async today(userId: string, limit = DAILY_LIMIT): Promise<SubmissionsToday> {
    const day = quotaDay();
    const [d] = await this.db.select().from(submissionDays).where(and(eq(submissionDays.userId, userId), eq(submissionDays.day, day)));
    return { day, submitted: d?.submitted ?? 0, inFlight: d?.reserved ?? 0, uncertain: d?.uncertain ?? 0, limit };
  }

  async attempts(userId: string, applicationId: string) {
    return this.db
      .select()
      .from(submissionAttempts)
      .where(and(eq(submissionAttempts.applicationId, applicationId), eq(submissionAttempts.userId, userId)))
      .orderBy(desc(submissionAttempts.createdAt));
  }

  /** Move a `submitting` attempt's slot: reserved → submitted | released | uncertain. */
  private async settle(tx: Tx, att: typeof submissionAttempts.$inferSelect, to: 'verified' | 'released' | 'uncertain', detail: string, confirmation: string | null) {
    await this.lockDay(tx, att.userId, att.day);
    const counter = { verified: { submitted: sql`${submissionDays.submitted} + 1` }, uncertain: { uncertain: sql`${submissionDays.uncertain} + 1` }, released: {} }[to];
    await tx
      .update(submissionDays)
      .set({ reserved: sql`${submissionDays.reserved} - 1`, ...counter })
      .where(and(eq(submissionDays.userId, att.userId), eq(submissionDays.day, att.day)));
    await tx.update(submissionAttempts).set({ status: to, detail, confirmation, finishedAt: new Date() }).where(eq(submissionAttempts.id, att.id));
    const status: ApplicationStatus = { verified: 'submitted', released: 'needs_user', uncertain: 'uncertain' }[to] as ApplicationStatus;
    await tx.update(applications).set({ status, updatedAt: new Date() }).where(eq(applications.id, att.applicationId));
    await appEvent(tx, att.applicationId, 'status', `${status}: ${detail}`);
    const [j] = await tx.select({ title: jobs.title, company: jobs.company, id: jobs.id }).from(jobs).innerJoin(applications, eq(applications.jobId, jobs.id)).where(eq(applications.id, att.applicationId));
    const what = `${j.title} @ ${j.company}`;
    const note = {
      verified: ['submitted', `Applied: ${what}`],
      released: ['attention', `Needs you: ${what} — ${detail}`],
      uncertain: ['failed', `Unconfirmed submission: ${what} — check and resolve`],
    } as const;
    await notify(tx, att.userId, note[to][0], note[to][1], `/jobs/${j.id}/form`);
    this.log.log(`attempt ${att.id} → ${to}: ${detail}`);
  }

  private async lockDay(tx: Tx, userId: string, day: string) {
    await tx.insert(submissionDays).values({ userId, day }).onConflictDoNothing();
    const [d] = await tx.select().from(submissionDays).where(and(eq(submissionDays.userId, userId), eq(submissionDays.day, day))).for('update');
    return d;
  }

  /** PRD §5.10 step 9: tailored resume (PDF: user wants PDF, 2026-11-25) when one passed validation, else the master upload. */
  async resume(userId: string, jobId: string): Promise<SubmitPayload['resume']> {
    const [t] = await this.db.select({ content: tailoredResumes.content }).from(tailoredResumes).where(and(eq(tailoredResumes.jobId, jobId), eq(tailoredResumes.userId, userId)));
    if (t?.content) {
      const name = (t.content.name || 'resume').replace(/[^\w-]+/g, '_');
      return { filename: `${name}.pdf`, mimeType: 'application/pdf', base64: renderPdf(t.content).toString('base64') };
    }
    const [m] = await this.db
      .select({ storageKey: resumeVersions.storageKey, filename: resumeVersions.filename, mimeType: resumeVersions.mimeType })
      .from(resumeVersions)
      .where(eq(resumeVersions.userId, userId))
      .orderBy(desc(resumeVersions.version))
      .limit(1);
    if (!m) throw new UnprocessableEntityException('Upload a resume first');
    return { filename: m.filename, mimeType: m.mimeType, base64: (await readStoredFile(m.storageKey)).toString('base64') };
  }
}
