import { BadRequestException, Inject, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { automationPatchSchema, QUEUES, type AutomationRun, type AutomationState } from '@autoapply/shared';
import { eq, sql } from 'drizzle-orm';
import { PgBoss, type WorkOptions } from 'pg-boss';
import { DB, type Db } from '../db/db';
import { automationState } from '../db/schema';
import { BOSS } from '../queue/queue.module';

type Handler = Parameters<PgBoss['work']>[2];
type Reg = { queue: string; opts: WorkOptions; handler: Handler; active: boolean };
/** Never offered for retry: a submission is never retried (Invariant 6). */
const RUN_STATES = ['created', 'retry', 'active', 'completed', 'cancelled', 'failed'];
const NO_RETRY = new Set<string>([QUEUES.applicationSubmit]);

/**
 * Global pause (PRD §5.14, ADR 0010). Automation queues register here instead of `boss.work`;
 * pause = offWork every one (the running job finishes, nothing new is fetched), resume = work again.
 * Settlement queues (`application.result`, `applications.sweep`) stay on plain `boss.work` and keep running.
 */
@Injectable()
export class AutomationService {
  private readonly log = new Logger(AutomationService.name);
  private readonly regs: Reg[] = [];

  constructor(
    @Inject(DB) private readonly db: Db,
    @Inject(BOSS) private readonly boss: PgBoss,
  ) {}

  async work<T = unknown>(queue: string, opts: WorkOptions, handler: (jobs: { id: string; data: T }[]) => Promise<unknown>) {
    const reg: Reg = { queue, opts, handler: handler as Handler, active: false };
    this.regs.push(reg);
    if (!(await this.state()).paused) await this.start(reg);
  }

  async state(): Promise<AutomationState> {
    const [row] = await this.db.select().from(automationState).where(eq(automationState.id, 1));
    if (!row) {
      await this.db.insert(automationState).values({ id: 1 }).onConflictDoNothing();
      return this.state();
    }
    return { paused: row.paused, autoSubmit: row.autoSubmit, updatedAt: row.updatedAt.toISOString() };
  }

  async isPaused() {
    return (await this.state()).paused;
  }

  async update(body: unknown) {
    const parsed = automationPatchSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException(parsed.error.issues);
    const { paused, autoSubmit } = parsed.data;
    await this.state(); // ensure the row exists
    await this.db
      .update(automationState)
      .set({ ...(paused !== undefined && { paused }), ...(autoSubmit !== undefined && { autoSubmit }), updatedAt: new Date() })
      .where(eq(automationState.id, 1));
    if (paused === true) await this.stopAll();
    if (paused === false) for (const r of this.regs) await this.start(r);
    return this.state();
  }

  /** Last 200 pg-boss jobs (their own 14-day history). `data` is never selected: submit payloads hold PII. */
  async runs(queue?: string, state?: string): Promise<AutomationRun[]> {
    if (state && !RUN_STATES.includes(state)) throw new BadRequestException(`state must be one of ${RUN_STATES.join(', ')}`);
    const { rows } = await this.db.execute<{
      id: string; name: string; state: AutomationRun['state']; retry_count: number; created_on: Date; started_on: Date | null; completed_on: Date | null; output: unknown;
    }>(sql`
      SELECT id, name, state, retry_count, created_on, started_on, completed_on, output FROM pgboss.job
      WHERE name NOT LIKE '\_\_%' ${queue ? sql`AND name = ${queue}` : sql``} ${state ? sql`AND state = ${state}::pgboss.job_state` : sql``}
      ORDER BY created_on DESC LIMIT 200`);
    return rows.map((r) => ({
      id: r.id, queue: r.name, state: r.state, retryCount: r.retry_count, output: r.output,
      createdOn: new Date(r.created_on).toISOString(),
      startedOn: r.started_on && new Date(r.started_on).toISOString(),
      completedOn: r.completed_on && new Date(r.completed_on).toISOString(),
    }));
  }

  /** Safe recovery (PRD §5.14): re-run a failed job. Submissions excluded. */
  async retry(queue: string, id: string) {
    if (NO_RETRY.has(queue)) throw new BadRequestException('Submissions are never retried automatically — submit again from the application');
    if (!Object.values(QUEUES).includes(queue as never)) throw new NotFoundException();
    const job = await this.boss.getJobById(queue, id);
    if (!job) throw new NotFoundException();
    if (job.state !== 'failed') throw new BadRequestException(`Job is ${job.state}, not failed`);
    await this.boss.retry(queue, id);
    return { ok: true };
  }

  private async start(r: Reg) {
    if (r.active) return;
    r.active = true;
    await this.boss.work(r.queue, r.opts, r.handler);
  }

  private async stopAll() {
    for (const r of this.regs) r.active = false;
    // wait: false — the API call returns now; the in-flight job of each queue finishes on its own
    await Promise.all([...new Set(this.regs.map((r) => r.queue))].map((q) => this.boss.offWork(q, { wait: false })));
    this.log.warn('automation paused');
  }
}
