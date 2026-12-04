import { BadRequestException, ConflictException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { applicationPatchSchema, extensionAnswersSchema, reviewAnswerSchema, savedAnswerInputSchema, type ApplicationStatus, type ReviewStatus, type SavedAnswerInput } from '@autoapply/shared';
import { and, asc, count, desc, eq, inArray } from 'drizzle-orm';
import { DB, type Db } from '../db/db';
import { applicationEvents, applications, jobs, reviewItems, savedAnswers, submissionAttempts } from '../db/schema';
import { appEvent, notify } from '../notifications/notify';
import { FormsService } from '../forms/forms.service';
import { LOCKED } from '../submit/submit.service';
import { applicationStatus, canSetManual, detected, planReview, toSavedAnswer, validateAnswer } from './review';

type Tx = Parameters<Parameters<Db['transaction']>[0]>[0];
const OPEN: ReviewStatus[] = ['pending', 'in_progress'];

/** Phase 7: prepared applications + review queue (PRD §5.9, ADR 0008). Never submits. */
@Injectable()
export class ApplicationsService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly forms: FormsService,
  ) {}

  /** Detect the form, create or refresh the job's single application (Invariant 2), sync review items. */
  async prepare(userId: string, jobId: string) {
    const { fields } = await this.forms.detect(userId, jobId);
    return this.db.transaction(async (tx) => {
      const [cur] = await tx.select({ status: applications.status }).from(applications).where(eq(applications.jobId, jobId)).for('update');
      assertEditable(cur?.status);
      const [app] = await tx
        .insert(applications)
        .values({ userId, jobId, status: 'needs_review', fields })
        .onConflictDoUpdate({ target: applications.jobId, set: { fields, updatedAt: new Date() } })
        .returning({ id: applications.id });
      const existing = await tx.select().from(reviewItems).where(eq(reviewItems.applicationId, app.id));
      const { create, removeIds } = planReview(fields, existing);
      if (removeIds.length) await tx.delete(reviewItems).where(inArray(reviewItems.id, removeIds));
      if (create.length) {
        await tx.insert(reviewItems).values(
          create.map((f) => ({ userId, applicationId: app.id, fieldName: f.name, field: detected(f), suggested: f.value, reason: f.reason })),
        );
      }
      await appEvent(tx, app.id, 'prepared', `Form read: ${fields.length} fields, ${create.length} new review item(s)`);
      const out = await this.refresh(tx, app.id);
      if (out.application.status === 'needs_review' && cur?.status !== 'needs_review') {
        const [j] = await tx.select({ title: jobs.title, company: jobs.company }).from(jobs).where(eq(jobs.id, jobId));
        await notify(tx, userId, 'review_required', `Needs your answers: ${j.title} @ ${j.company}`, '/review');
      }
      return out;
    });
  }

  /** PRD §5.12 manual statuses + notes. Never moves an application into or out of the submission flow. */
  async patch(userId: string, id: string, body: unknown) {
    const parsed = applicationPatchSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException(parsed.error.issues);
    const { status, notes } = parsed.data;
    return this.db.transaction(async (tx) => {
      const [a] = await tx.select().from(applications).where(and(eq(applications.id, id), eq(applications.userId, userId))).for('update');
      if (!a) throw new NotFoundException();
      if (status && status !== a.status) {
        if (!canSetManual(a.status, status)) throw new ConflictException(`Can't mark a ${a.status} application as ${status}`);
        await tx.update(applications).set({ status, updatedAt: new Date() }).where(eq(applications.id, id));
        await appEvent(tx, id, 'status', `${a.status} → ${status} (by you)`);
      }
      if (notes !== undefined && notes !== a.notes) {
        await tx.update(applications).set({ notes, updatedAt: new Date() }).where(eq(applications.id, id));
        await appEvent(tx, id, 'note', notes ? 'Notes updated' : 'Notes cleared');
      }
      return this.load(tx, id);
    });
  }

  async events(userId: string, id: string) {
    const [a] = await this.db.select({ id: applications.id }).from(applications).where(and(eq(applications.id, id), eq(applications.userId, userId)));
    if (!a) throw new NotFoundException();
    return this.db.select().from(applicationEvents).where(eq(applicationEvents.applicationId, id)).orderBy(desc(applicationEvents.at));
  }

  async list(userId: string) {
    const [rows, open] = await Promise.all([
      this.db
        .select({ id: applications.id, jobId: applications.jobId, status: applications.status, createdAt: applications.createdAt, updatedAt: applications.updatedAt, title: jobs.title, company: jobs.company, url: jobs.url })
        .from(applications)
        .innerJoin(jobs, eq(jobs.id, applications.jobId))
        .where(eq(applications.userId, userId))
        .orderBy(desc(applications.updatedAt)),
      this.db
        .select({ applicationId: reviewItems.applicationId, n: count() })
        .from(reviewItems)
        .where(and(eq(reviewItems.userId, userId), inArray(reviewItems.status, OPEN)))
        .groupBy(reviewItems.applicationId),
    ]);
    const byApp = new Map(open.map((o) => [o.applicationId, o.n]));
    return rows.map((r) => ({ ...r, openItems: byApp.get(r.id) ?? 0 }));
  }

  async get(userId: string, id: string) {
    const [app] = await this.db.select({ id: applications.id }).from(applications).where(and(eq(applications.id, id), eq(applications.userId, userId)));
    if (!app) throw new NotFoundException();
    return this.load(this.db, id);
  }

  async forJob(userId: string, jobId: string) {
    const [app] = await this.db.select({ id: applications.id }).from(applications).where(and(eq(applications.jobId, jobId), eq(applications.userId, userId)));
    return app ? this.load(this.db, app.id) : null;
  }

  queue(userId: string, all: boolean) {
    return this.db
      .select({ item: reviewItems, jobId: jobs.id, title: jobs.title, company: jobs.company })
      .from(reviewItems)
      .innerJoin(applications, eq(applications.id, reviewItems.applicationId))
      .innerJoin(jobs, eq(jobs.id, applications.jobId))
      .where(and(eq(reviewItems.userId, userId), all ? undefined : inArray(reviewItems.status, OPEN)))
      .orderBy(asc(reviewItems.createdAt));
  }

  async answer(userId: string, itemId: string, body: unknown) {
    const parsed = reviewAnswerSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException(parsed.error.issues);
    const { value, save } = parsed.data;
    return this.db.transaction(async (tx) => {
      const item = await this.item(tx, userId, itemId);
      await this.lockEditable(tx, item.applicationId);
      const err = validateAnswer(item.field, value);
      if (err) throw new BadRequestException(err);
      await tx.update(reviewItems).set({ status: 'answered', answer: value, updatedAt: new Date() }).where(eq(reviewItems.id, item.id));
      const reusable = save ? toSavedAnswer(item.field, value) : null;
      if (reusable) await saveAnswer(tx, userId, reusable);
      return { ...(await this.refresh(tx, item.applicationId)), saved: !!reusable };
    });
  }

  /**
   * Answers the user typed into the live form during a handoff (ADR 0014): saved for reuse so the question is never asked
   * again. Only fields of that attempt's application; select answers must be one of the field's option labels.
   */
  async captureAnswers(userId: string, body: unknown) {
    const parsed = extensionAnswersSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException(parsed.error.issues);
    const { attemptId, answers } = parsed.data;
    return this.db.transaction(async (tx) => {
      const [a] = await tx
        .select({ fields: applications.fields })
        .from(submissionAttempts)
        .innerJoin(applications, eq(applications.id, submissionAttempts.applicationId))
        .where(and(eq(submissionAttempts.id, attemptId), eq(submissionAttempts.userId, userId)));
      if (!a) throw new NotFoundException();
      let saved = 0;
      for (const { fieldName, value } of answers) {
        const f = a.fields.find((x) => x.name === fieldName);
        if (!f) continue;
        const v = f.type === 'select' ? f.options.find((o) => o.label.trim().toLowerCase() === value.toLowerCase())?.value : value;
        const data = v === undefined ? null : toSavedAnswer(detected(f), v);
        if (data) {
          await saveAnswer(tx, userId, data);
          saved++;
        }
      }
      return { saved };
    });
  }

  async dismiss(userId: string, itemId: string) {
    return this.db.transaction(async (tx) => {
      const item = await this.item(tx, userId, itemId);
      await this.lockEditable(tx, item.applicationId);
      if (item.field.required) throw new BadRequestException('Required field: answer it, or ignore the job');
      await tx.update(reviewItems).set({ status: 'dismissed', answer: null, updatedAt: new Date() }).where(eq(reviewItems.id, item.id));
      return this.refresh(tx, item.applicationId);
    });
  }

  async start(userId: string, itemId: string) {
    const item = await this.item(this.db, userId, itemId);
    if (item.status === 'pending') await this.db.update(reviewItems).set({ status: 'in_progress', updatedAt: new Date() }).where(eq(reviewItems.id, item.id));
    return { ok: true };
  }

  /** Phase 8: once a submission started, the answers it was built from are frozen. */
  private async lockEditable(tx: Tx, applicationId: string) {
    const [a] = await tx.select({ status: applications.status }).from(applications).where(eq(applications.id, applicationId)).for('update');
    assertEditable(a?.status);
  }

  private async item(tx: Tx | Db, userId: string, id: string) {
    const [item] = await tx.select().from(reviewItems).where(and(eq(reviewItems.id, id), eq(reviewItems.userId, userId)));
    if (!item) throw new NotFoundException();
    return item;
  }

  private async load(tx: Tx | Db, id: string) {
    const [[application], items] = await Promise.all([
      tx.select().from(applications).where(eq(applications.id, id)),
      tx.select().from(reviewItems).where(eq(reviewItems.applicationId, id)).orderBy(asc(reviewItems.createdAt)),
    ]);
    return { application, items };
  }

  /** "Resume" the application (PRD §5.9): recompute status after any change; Phase 8 picks up `ready`. */
  private async refresh(tx: Tx, id: string) {
    const { application, items } = await this.load(tx, id);
    const status = applicationStatus(application.fields, items);
    if (status !== application.status) {
      await tx.update(applications).set({ status, updatedAt: new Date() }).where(eq(applications.id, id));
      await appEvent(tx, id, 'status', `${application.status} → ${status}`);
      application.status = status;
    }
    return { application, items };
  }
}

/** One saved answer per exact question text: update instead of piling up near-copies. */
async function saveAnswer(tx: Tx, userId: string, input: SavedAnswerInput) {
  const data = savedAnswerInputSchema.parse(input);
  const [same] = await tx.select({ id: savedAnswers.id }).from(savedAnswers).where(and(eq(savedAnswers.userId, userId), eq(savedAnswers.question, data.question)));
  if (same) await tx.update(savedAnswers).set({ ...data, updatedAt: new Date() }).where(eq(savedAnswers.id, same.id));
  else await tx.insert(savedAnswers).values({ ...data, userId });
}

function assertEditable(status: ApplicationStatus | undefined) {
  if (status && LOCKED.includes(status)) throw new ConflictException(`Application is ${status}; it can't be changed`);
}
