import { Inject, Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { QUEUES, type JobsMatchPayload } from '@autoapply/shared';
import { and, eq, inArray, isNull, or } from 'drizzle-orm';
import { createHash } from 'node:crypto';
import { PgBoss } from 'pg-boss';
import { DB, type Db } from '../db/db';
import { jobMatches, jobs } from '../db/schema';
import { MatchQuotaExhausted, matchJob } from '../llm/match-job';
import { ProfileService } from '../profile/profile.service';
import { AutomationService } from '../automation/automation.service';
import { notify } from '../notifications/notify';
import { BOSS } from '../queue/queue.module';
import { classify, pickProfile, weightedScore } from './score';

/** Background AI matching, one job at a time (PRD §5.5, ADR 0004). */
@Injectable()
export class MatchService implements OnModuleInit {
  private readonly log = new Logger(MatchService.name);

  constructor(
    @Inject(DB) private readonly db: Db,
    @Inject(BOSS) private readonly boss: PgBoss,
    private readonly automation: AutomationService,
    private readonly profile: ProfileService,
  ) {}

  async onModuleInit() {
    await this.automation.work<JobsMatchPayload>(QUEUES.jobsMatch, { localConcurrency: 1, batchSize: 1 }, async ([job]) => this.runMatch(job.data.jobId));
    await this.automation.work(QUEUES.jobsMatchSweep, {}, async () => this.sweep());
    await this.boss.schedule(QUEUES.jobsMatchSweep, '0 * * * *');
  }

  /** Queue matching for these jobs (duplicates skipped). Unchanged inputs are skipped by the worker. */
  async enqueue(jobIds: string[]) {
    if (!jobIds.length) return 0;
    const rows = await this.db
      .select({ id: jobs.id, userId: jobs.userId })
      .from(jobs)
      .where(and(inArray(jobs.id, jobIds), isNull(jobs.duplicateOfId)));
    if (!rows.length) return 0;
    await this.db
      .insert(jobMatches)
      .values(rows.map((r) => ({ jobId: r.id, userId: r.userId, status: 'pending' as const })))
      .onConflictDoNothing();
    // stately queue + singletonKey: at most one queued job per job id; null = already queued
    for (const r of rows) await this.boss.send(QUEUES.jobsMatch, { jobId: r.id } satisfies JobsMatchPayload, { singletonKey: r.id });
    return rows.length;
  }

  async rescoreAll(userId: string) {
    const rows = await this.db.select({ id: jobs.id }).from(jobs).where(and(eq(jobs.userId, userId), isNull(jobs.duplicateOfId)));
    return { queued: await this.enqueue(rows.map((r) => r.id)) };
  }

  /** Backfill: jobs never matched, or pending ones whose queue job was lost. */
  async sweep() {
    const rows = await this.db
      .select({ id: jobs.id })
      .from(jobs)
      .leftJoin(jobMatches, eq(jobMatches.jobId, jobs.id))
      .where(and(isNull(jobs.duplicateOfId), or(isNull(jobMatches.jobId), eq(jobMatches.status, 'pending'))));
    const n = await this.enqueue(rows.map((r) => r.id));
    if (n) this.log.log(`sweep: ${n} job(s) queued for matching`);
  }

  async runMatch(jobId: string) {
    const [job] = await this.db.select().from(jobs).where(eq(jobs.id, jobId));
    if (!job || job.duplicateOfId) return;

    const profile = pickProfile(await this.profile.get(job.userId));
    const input = {
      title: job.title,
      company: job.company,
      location: job.location,
      workMode: job.workMode,
      employmentType: job.employmentType,
      salary: job.salaryMin ?? job.salaryMax ? `${job.salaryMin ?? '?'}-${job.salaryMax ?? '?'} ${job.currency}` : '',
      skills: job.skills,
      experience: job.experience,
      seniority: job.seniority,
      // shortcut: first 6k chars only (token budget); long postings may lose late requirements
      description: job.description.slice(0, 6000),
    };
    // model not hashed: rotation (ADR 0004) must not trigger rescoring
    const inputHash = createHash('sha256').update(JSON.stringify([input, profile])).digest('hex');
    const [prev] = await this.db.select({ status: jobMatches.status, inputHash: jobMatches.inputHash }).from(jobMatches).where(eq(jobMatches.jobId, jobId));
    if (prev?.status === 'done' && prev.inputHash === inputHash) return;

    const save = (set: Partial<typeof jobMatches.$inferInsert>) => {
      const row = { status: 'failed' as const, ...set, inputHash, updatedAt: new Date() };
      return this.db.insert(jobMatches).values({ jobId, userId: job.userId, ...row }).onConflictDoUpdate({ target: jobMatches.jobId, set: row });
    };

    if (!profile) {
      // not retried: rescore after the profile is filled in
      await save({ error: 'Profile empty — upload a resume or fill in skills/experience first' });
      return;
    }
    try {
      const { analysis, model } = await matchJob(profile, input);
      const score = weightedScore(analysis.criteria);
      const [prev] = await this.db.select({ c: jobMatches.classification }).from(jobMatches).where(eq(jobMatches.jobId, jobId));
      await save({ status: 'done', score, classification: classify(score), analysis, model, error: null });
      if (classify(score) === 'strong' && prev?.c !== 'strong') await notify(this.db, job.userId, 'strong_match', `Strong match (${score}): ${job.title} @ ${job.company}`, '/jobs');
      this.log.log(`matched ${job.title} @ ${job.company}: ${score} (${model})`);
    } catch (e) {
      if (e instanceof MatchQuotaExhausted) {
        // not a failure: stays pending, hourly sweep re-queues it once quota frees up
        await save({ status: 'pending', error: e.message });
        return;
      }
      const error = e instanceof Error ? e.message : String(e);
      // old score (if any) kept visible; pg-boss retries with backoff
      await save({ error: error.slice(0, 500) });
      throw e;
    }
  }
}
