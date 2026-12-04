import { Inject, Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { QUEUES } from '@autoapply/shared';
import { and, count, desc, eq, inArray, isNull, ne, or, sql } from 'drizzle-orm';
import { PgBoss } from 'pg-boss';
import { AutomationService } from '../automation/automation.service';
import { DB, type Db } from '../db/db';
import { applications, jobMatches, jobs, tailoredResumes } from '../db/schema';
import { BOSS } from '../queue/queue.module';
import { TailorService } from '../tailor/tailor.service';
import { ApplicationsService } from './applications.service';

/** Prepared applications (ready or waiting on your answers) kept ahead of auto-submit; more would spend LLM quota and flood /review. */
export const BACKLOG = 8;
export const PIPELINE_EVERY_MIN = 5;
const MAX_TAILORING = 2;
const ACTIONS_PER_TICK = 2;
const RETRY_FAILED_MS = 24 * 60 * 60_000;

/**
 * ADR 0016: matched job → tailored resume → prepared application, with no clicks. Auto-submit (ADR 0010) then sends
 * `ready` ones; questions it can't answer go to /review once and are reused after (ADR 0015). Runs only while
 * auto-submit is on and automation isn't paused. Best matches first.
 */
@Injectable()
export class PipelineService implements OnModuleInit {
  private readonly log = new Logger(PipelineService.name);
  // shortcut: in-memory; a restart retries broken jobs once more. Persist if that gets noisy.
  private readonly failed = new Map<string, number>();
  /** for the live activity panel: last run + what it did (newest first, in memory) */
  lastRun: { at: Date; result: string } | null = null;
  readonly log10: { at: Date; text: string; jobId: string }[] = [];

  constructor(
    @Inject(DB) private readonly db: Db,
    @Inject(BOSS) private readonly boss: PgBoss,
    private readonly automation: AutomationService,
    private readonly tailor: TailorService,
    private readonly applications: ApplicationsService,
  ) {}

  async onModuleInit() {
    await this.automation.work(QUEUES.applicationsPipeline, {}, async () => this.tick());
    await this.boss.schedule(QUEUES.applicationsPipeline, `*/${PIPELINE_EVERY_MIN} * * * *`);
  }

  /** userId: limit to one user (tests share the dev DB) */
  async tick(userId?: string) {
    const r = await this.step(userId);
    this.lastRun = { at: new Date(), result: 'skipped' in r ? `Waiting: ${r.skipped}` : r.done.length ? `${r.done.length} step(s) started` : 'Nothing new to prepare' };
    return r;
  }

  private note(text: string, jobId: string) {
    this.log10.unshift({ at: new Date(), text, jobId });
    this.log10.length = Math.min(this.log10.length, 10);
  }

  private async step(userId?: string) {
    const st = await this.automation.state();
    if (!st.autoSubmit || st.paused) return { skipped: st.paused ? 'paused' : 'auto-submit off' } as const;
    const [[{ ready }], [{ tailoring }]] = await Promise.all([
      this.db.select({ ready: count() }).from(applications).where(and(inArray(applications.status, ['ready', 'needs_review']), userId ? eq(applications.userId, userId) : undefined)),
      this.db.select({ tailoring: count() }).from(tailoredResumes).where(and(eq(tailoredResumes.status, 'pending'), userId ? eq(tailoredResumes.userId, userId) : undefined)),
    ]);
    // jobs the user clicked AutoApply on (triage 'apply', ADR 0017) skip the score gate and the backlog cap
    const picked = eq(jobs.triage, 'apply');
    const full = ready >= BACKLOG;

    const next = await this.db
      .select({ jobId: jobs.id, userId: jobs.userId, title: jobs.title, company: jobs.company, tailor: tailoredResumes.status })
      .from(jobs)
      .leftJoin(jobMatches, eq(jobMatches.jobId, jobs.id)) // a picked job may not be scored yet
      .leftJoin(applications, eq(applications.jobId, jobs.id))
      .leftJoin(tailoredResumes, eq(tailoredResumes.jobId, jobs.id))
      .where(
        and(
          full ? picked : or(picked, inArray(jobMatches.classification, ['strong', 'good'])),
          inArray(jobs.source, ['greenhouse', 'ashby']), // the forms auto-apply supports (forms/ats.ts)
          isNull(applications.id),
          isNull(jobs.duplicateOfId),
          ne(jobs.triage, 'ignored'),
          userId ? eq(jobs.userId, userId) : undefined,
        ),
      )
      .orderBy(desc(sql`${jobs.triage} = 'apply'`), sql`${jobMatches.score} desc nulls last`)
      .limit(30);

    if (full && !next.length) return { skipped: `${ready} applications already prepared (ready or in review)` };

    const done: string[] = [];
    let tailorSlots = MAX_TAILORING - tailoring;
    for (const j of next) {
      if (done.length >= ACTIONS_PER_TICK) break;
      if ((this.failed.get(j.jobId) ?? 0) > Date.now()) continue;
      if (j.tailor === 'pending') continue; // wait for it
      try {
        if (!j.tailor) {
          if (tailorSlots-- <= 0) continue;
          await this.tailor.request(j.userId, j.jobId);
          done.push(`tailor ${j.jobId}`);
          this.note(`Tailoring resume: ${j.title} @ ${j.company}`, j.jobId);
        } else {
          // tailor done, or failed validation → submit uses the master resume (SubmitService.resume)
          await this.applications.prepare(j.userId, j.jobId);
          done.push(`prepare ${j.jobId}`);
          this.note(`Prepared application: ${j.title} @ ${j.company}`, j.jobId);
        }
      } catch (e) {
        this.failed.set(j.jobId, Date.now() + RETRY_FAILED_MS);
        this.log.warn(`pipeline ${j.jobId}: ${(e as Error).message.slice(0, 200)}`);
        this.note(`Skipped for 24 h: ${j.title} @ ${j.company} — ${(e as Error).message.slice(0, 120)}`, j.jobId);
      }
    }
    // submit now instead of on the next */10 auto-submit tick (ADR 0019)
    if (done.some((d) => d.startsWith('prepare '))) await this.boss.send(QUEUES.applicationsAutoSubmit, {});
    return { ready, done } as { ready: number; done: string[] };
  }
}
