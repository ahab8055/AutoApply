import { BadRequestException, Inject, Injectable, Logger, NotFoundException, OnModuleInit } from '@nestjs/common';
import { QUEUES, type ResumeTailorPayload, type TailoredRecord } from '@autoapply/shared';
import { and, eq } from 'drizzle-orm';
import { PgBoss } from 'pg-boss';
import { DB, type Db } from '../db/db';
import { jobMatches, jobs, tailoredResumes } from '../db/schema';
import { MatchQuotaExhausted } from '../llm/rotate';
import { tailorResume } from '../llm/tailor-resume';
import { ProfileService } from '../profile/profile.service';
import { AutomationService } from '../automation/automation.service';
import { notify } from '../notifications/notify';
import { BOSS } from '../queue/queue.module';
import { assembleResume, sectionsOf, tailorInput, validateTailored } from './tailor';

/** Job-specific resume from the structured profile; never fabricates (PRD §5.3, ADR 0006). */
@Injectable()
export class TailorService implements OnModuleInit {
  private readonly log = new Logger(TailorService.name);

  constructor(
    @Inject(DB) private readonly db: Db,
    @Inject(BOSS) private readonly boss: PgBoss,
    private readonly automation: AutomationService,
    private readonly profile: ProfileService,
  ) {}

  async onModuleInit() {
    await this.automation.work<ResumeTailorPayload>(QUEUES.resumeTailor, { localConcurrency: 1, batchSize: 1 }, async ([job]) => this.run(job.data.jobId));
  }

  async request(userId: string, jobId: string) {
    const [job] = await this.db.select({ id: jobs.id }).from(jobs).where(and(eq(jobs.id, jobId), eq(jobs.userId, userId)));
    if (!job) throw new NotFoundException();
    const s = sectionsOf(await this.profile.get(userId));
    if (!s.experience?.items.length && !s.skills?.technical.length) throw new BadRequestException('Profile empty — upload a resume or fill in skills/experience first');
    const row = { status: 'pending' as const, error: null, violations: null, updatedAt: new Date() };
    await this.db.insert(tailoredResumes).values({ jobId, userId, ...row }).onConflictDoUpdate({ target: tailoredResumes.jobId, set: row });
    // stately + singletonKey: a second click while queued is a no-op
    await this.boss.send(QUEUES.resumeTailor, { jobId } satisfies ResumeTailorPayload, { singletonKey: jobId });
    return { status: 'pending' };
  }

  async get(userId: string, jobId: string): Promise<TailoredRecord> {
    const [row] = await this.db.select().from(tailoredResumes).where(and(eq(tailoredResumes.jobId, jobId), eq(tailoredResumes.userId, userId)));
    if (!row) throw new NotFoundException();
    const { userId: _u, ...rest } = row;
    return { ...rest, updatedAt: row.updatedAt.toISOString() };
  }

  async run(jobId: string) {
    const [job] = await this.db.select().from(jobs).where(eq(jobs.id, jobId));
    if (!job) return;
    const [match] = await this.db.select({ analysis: jobMatches.analysis }).from(jobMatches).where(eq(jobMatches.jobId, jobId));
    const s = sectionsOf(await this.profile.get(job.userId));
    const save = (set: Partial<typeof tailoredResumes.$inferInsert>) =>
      this.db.update(tailoredResumes).set({ ...set, updatedAt: new Date() }).where(eq(tailoredResumes.jobId, jobId));

    const input = {
      title: job.title,
      company: job.company,
      skills: job.skills,
      experience: job.experience,
      seniority: job.seniority,
      missingSkills: match?.analysis?.missingSkills ?? [],
      // shortcut: first 6k chars only (token budget), same as matching
      description: job.description.slice(0, 6000),
    };
    const jobTerms = [...job.skills, ...input.missingSkills];
    try {
      let violations: string[] = [];
      // one retry with the validator's findings fed back, then hard fail
      for (let attempt = 0; attempt < 2; attempt++) {
        const { output, model } = await tailorResume(tailorInput(s), input, violations);
        violations = validateTailored(output, s, jobTerms);
        if (!violations.length) {
          await save({ status: 'done', content: assembleResume(output, s), violations: null, error: null, model });
          this.log.log(`tailored resume for ${job.title} @ ${job.company} (${model}, attempt ${attempt + 1})`);
          return;
        }
        this.log.warn(`tailor attempt ${attempt + 1} rejected for ${job.id}: ${violations.length} violation(s)`);
      }
      await save({ status: 'failed', violations, error: 'Generated resume failed the fabrication check' });
      await notify(this.db, job.userId, 'attention', `Tailored resume failed the fabrication check: ${job.title} @ ${job.company}`, `/jobs/${jobId}/resume`);
    } catch (e) {
      const error = e instanceof MatchQuotaExhausted ? `${e.message} — try again later` : e instanceof Error ? e.message : String(e);
      await save({ status: 'failed', error: error.slice(0, 500) });
      await notify(this.db, job.userId, 'attention', `Resume tailoring failed: ${job.title} @ ${job.company}`, `/jobs/${jobId}/resume`);
    } finally {
      // prepare now instead of on the next */5 pipeline tick (ADR 0019); the tick checks pause/auto-submit itself
      await this.boss.send(QUEUES.applicationsPipeline, {});
    }
  }
}
