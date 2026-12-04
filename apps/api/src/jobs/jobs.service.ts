import { BadRequestException, Inject, Injectable, Logger, NotFoundException, OnModuleInit } from '@nestjs/common';
import { jobSchema, QUEUES, type JobOrigin, type JobTriage, type JobSourceInput, type JobsDiscoverPayload, type JobsHnDiscoverPayload, type SectionData, type ManualImportInput, manualImportSchema, extensionJobsSchema } from '@autoapply/shared';
import { and, desc, eq, getTableColumns, isNull, sql } from 'drizzle-orm';
import { createHash } from 'node:crypto';
import { PgBoss } from 'pg-boss';
import { DB, type Db } from '../db/db';
import { applications, jobMatches, jobs, jobSources, tailoredResumes, users } from '../db/schema';
import { extractJob } from '../llm/extract-job';
import { MatchService } from '../match/match.service';
import { ProfileService } from '../profile/profile.service';
import { AutomationService } from '../automation/automation.service';
import { notify } from '../notifications/notify';
import { BOSS } from '../queue/queue.module';
import { ADAPTERS, type RawJob } from './adapters';
import { workModeFrom } from './adapters/types';
import { dedupeKey } from './dedupe';
import { hnBoardTokens } from './hn';
import { titleFilter } from './title-filter';

const { description: _d, ...jobColumns } = getTableColumns(jobs);
const listColumns = {
  ...jobColumns,
  matchStatus: jobMatches.status,
  matchScore: jobMatches.score,
  matchClass: jobMatches.classification,
  matchError: jobMatches.error,
  matchingSkills: sql<string[] | null>`${jobMatches.analysis}->'matchingSkills'`,
  missingSkills: sql<string[] | null>`${jobMatches.analysis}->'missingSkills'`,
  tailorStatus: tailoredResumes.status,
};

@Injectable()
export class JobsService implements OnModuleInit {
  private readonly log = new Logger(JobsService.name);

  constructor(
    @Inject(DB) private readonly db: Db,
    @Inject(BOSS) private readonly boss: PgBoss,
    private readonly automation: AutomationService,
    private readonly match: MatchService,
    private readonly profile: ProfileService,
  ) {}

  async onModuleInit() {
    await this.automation.work<JobsDiscoverPayload>(QUEUES.jobsDiscover, {}, async ([job]) => this.runSource(job.data.sourceId));
    await this.automation.work(QUEUES.jobsDiscoverAll, {}, async () => this.enqueueAll());
    await this.boss.schedule(QUEUES.jobsDiscoverAll, '0 */6 * * *');
    await this.automation.work<JobsHnDiscoverPayload>(QUEUES.jobsHnDiscover, {}, async ([job]) => this.discoverHn(job.data));
    // threads are posted on the 1st/2nd of each month
    await this.boss.schedule(QUEUES.jobsHnDiscover, '0 6 3 * *', { months: 1 } satisfies JobsHnDiscoverPayload);
  }

  // ---- jobs ----

  list(userId: string, all: boolean) {
    return this.db
      .select(listColumns)
      .from(jobs)
      .leftJoin(jobMatches, eq(jobMatches.jobId, jobs.id))
      .leftJoin(tailoredResumes, eq(tailoredResumes.jobId, jobs.id))
      .where(and(eq(jobs.userId, userId), all ? undefined : isNull(jobs.duplicateOfId)))
      .orderBy(desc(jobs.discoveredAt))
      .limit(1000);
  }

  async get(userId: string, id: string) {
    const [row] = await this.db
      .select({ ...listColumns, description: jobs.description, matchAnalysis: jobMatches.analysis })
      .from(jobs)
      .leftJoin(jobMatches, eq(jobMatches.jobId, jobs.id))
      .leftJoin(tailoredResumes, eq(tailoredResumes.jobId, jobs.id))
      .where(and(eq(jobs.id, id), eq(jobs.userId, userId)));
    if (!row) throw new NotFoundException();
    return row;
  }

  async setTriage(userId: string, id: string, triage: JobTriage) {
    const rows = await this.db.update(jobs).set({ triage }).where(and(eq(jobs.id, id), eq(jobs.userId, userId))).returning({ id: jobs.id });
    if (!rows.length) throw new NotFoundException();
    return { id, triage };
  }

  /** Insert new jobs, refresh known ones. New job matching another's dedupe key is linked as its duplicate. */
  async upsertJobs(userId: string, source: JobOrigin, raw: RawJob[]) {
    const counts = { new: 0, updated: 0, duplicates: 0, invalid: 0 };
    const ids: string[] = [];
    /** same order as ids: the original job when this one is a cross-source duplicate */
    const canonical: string[] = [];
    await this.db.transaction(async (tx) => {
      for (const r of raw) {
        // external data: validate, skip bad records instead of failing the whole source
        const parsed = jobSchema.safeParse(r);
        // url is rendered as a link: only http(s), never javascript: etc.
        if (!parsed.success || !r.externalId || !/^https?:\/\//i.test(r.url)) {
          counts.invalid++;
          continue;
        }
        const job = parsed.data;
        const key = dedupeKey(job.company, job.title, job.location);
        const [row] = await tx
          .insert(jobs)
          .values({
            ...job,
            userId,
            source,
            externalId: r.externalId,
            url: r.url,
            dedupeKey: key,
            duplicateOfId: sql`(select id from jobs where user_id = ${userId} and dedupe_key = ${key} and duplicate_of_id is null order by discovered_at limit 1)`,
          })
          .onConflictDoUpdate({
            target: [jobs.userId, jobs.source, jobs.externalId],
            set: { ...job, dedupeKey: key, lastSeenAt: new Date() },
          })
          .returning({ id: jobs.id, inserted: sql<boolean>`xmax = 0`, duplicateOfId: jobs.duplicateOfId });
        ids.push(row.id);
        canonical.push(row.duplicateOfId ?? row.id);
        if (!row.inserted) counts.updated++;
        else if (row.duplicateOfId) counts.duplicates++;
        else counts.new++;
      }
    });
    return { ...counts, ids, canonical };
  }

  async importManual(userId: string, body: unknown) {
    const parsed = manualImportSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException(parsed.error.issues);
    const { url, text } = parsed.data satisfies ManualImportInput;
    const u = new URL(url);

    for (const adapter of Object.values(ADAPTERS)) {
      const m = adapter.matchUrl(u);
      if (!m) continue;
      const raw = await adapter.fetchOne(m.token, m.id).catch((e: Error) => {
        throw new BadRequestException(`Could not fetch that ${adapter.kind} job: ${e.message}`);
      });
      return this.importedResult(userId, await this.upsertJobs(userId, adapter.kind, [raw]));
    }

    // LinkedIn/Wellfound/Career Hound etc. are never fetched (ADR 0003): user pastes the posting
    if (text.trim().length < 100) throw new BadRequestException('Paste the job description (at least 100 characters). Only Greenhouse/Lever links are fetched automatically.');
    const extracted = await extractJob(text).catch((e: Error) => {
      throw new BadRequestException(`Job extraction failed: ${e.message}`);
    });
    // shortcut: identity = host+path; query-string job ids (e.g. ?currentJobId=) aren't recognized
    const externalId = createHash('sha256').update(`${u.host.toLowerCase()}${u.pathname.replace(/\/+$/, '')}`).digest('hex');
    const raw: RawJob = { ...extracted, applyUrl: extracted.applyUrl || url, externalId, url };
    return this.importedResult(userId, await this.upsertJobs(userId, 'manual', [raw]));
  }

  /**
   * Jobs the user sent from a LinkedIn/Indeed page (ADR 0014). A company-site link to a supported board is fetched
   * from that board instead, so the job can auto-apply; the rest are stored as seen (tracked + matched only).
   */
  async importFromExtension(userId: string, body: unknown) {
    const parsed = extensionJobsSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException(parsed.error.issues);
    const { source, jobs: seen, apply } = parsed.data;
    const counts = { new: 0, updated: 0, duplicates: 0, invalid: 0 };
    const ids: string[] = [];
    const canonical: string[] = [];
    const add = (r: Awaited<ReturnType<JobsService['upsertJobs']>>) => {
      for (const k of Object.keys(counts) as (keyof typeof counts)[]) counts[k] += r[k];
      ids.push(...r.ids);
      canonical.push(...r.canonical);
    };
    const plain: RawJob[] = [];
    for (const j of seen) {
      const board = /^https?:\/\//i.test(j.applyUrl) ? this.boardOf(new URL(j.applyUrl)) : null;
      const raw = board && (await board.adapter.fetchOne(board.token, board.id).catch(() => null));
      if (board && raw) add(await this.upsertJobs(userId, board.adapter.kind, [raw]));
      else
        plain.push({
          title: j.title, company: j.company, location: j.location, description: j.description,
          workMode: workModeFrom(`${j.location} ${j.description}`), employmentType: '', salaryMin: null, salaryMax: null, currency: '',
          skills: [], experience: '', seniority: '', publishedAt: '', applyUrl: j.applyUrl || j.url, externalId: j.externalId, url: j.url,
        });
    }
    if (plain.length) add(await this.upsertJobs(userId, source, plain));
    await this.queueMatches(ids);
    if (!apply || !canonical[0]) return { ...counts, picked: null };
    // inline button sends one job: mark the original (not a duplicate copy) so the pipeline picks it up (ADR 0017)
    const jobId = canonical[0];
    const [j] = await this.db.update(jobs).set({ triage: 'apply' }).where(and(eq(jobs.id, jobId), eq(jobs.userId, userId))).returning({ source: jobs.source });
    const [app] = await this.db.select({ status: applications.status }).from(applications).where(eq(applications.jobId, jobId));
    // the sources auto-apply can fill (forms/ats.ts), same list as PipelineService
    return { ...counts, picked: { jobId, supported: j.source === 'greenhouse' || j.source === 'ashby', application: app?.status ?? null } };
  }

  private boardOf(u: URL) {
    for (const adapter of Object.values(ADAPTERS)) {
      const m = adapter.matchUrl(u);
      if (m) return { adapter, ...m };
    }
    return null;
  }

  private async importedResult(userId: string, r: Awaited<ReturnType<JobsService['upsertJobs']>>) {
    if (!r.ids.length) throw new BadRequestException('Job data was incomplete or invalid');
    await this.queueMatches(r.ids);
    const { ids, canonical: _c, ...counts } = r;
    return { ...counts, job: await this.get(userId, ids[0]) };
  }

  /** Jobs are already saved; a queueing error must not fail the import. Hourly sweep catches missed ones. */
  private queueMatches(ids: string[]) {
    return this.match.enqueue(ids).catch((e: Error) => this.log.warn(`match enqueue failed: ${e.message}`));
  }

  // ---- sources ----

  listSources(userId: string) {
    return this.db.select().from(jobSources).where(eq(jobSources.userId, userId)).orderBy(jobSources.createdAt);
  }

  async addSource(userId: string, input: JobSourceInput) {
    const [row] = await this.db.insert(jobSources).values({ ...input, userId }).onConflictDoNothing().returning();
    if (!row) throw new BadRequestException('That source already exists');
    await this.enqueue(row.id);
    return row;
  }

  async removeSource(userId: string, id: string) {
    // imported jobs stay; they are the user's data
    const rows = await this.db.delete(jobSources).where(and(eq(jobSources.id, id), eq(jobSources.userId, userId))).returning({ id: jobSources.id });
    if (!rows.length) throw new NotFoundException();
  }

  async runNow(userId: string, id?: string) {
    const rows = await this.db
      .select({ id: jobSources.id })
      .from(jobSources)
      .where(and(eq(jobSources.userId, userId), eq(jobSources.enabled, true), id ? eq(jobSources.id, id) : undefined));
    if (id && !rows.length) throw new NotFoundException();
    for (const r of rows) await this.enqueue(r.id);
    return { queued: rows.length };
  }

  async queueHnDiscovery(userId: string, months: number) {
    const id = await this.boss.send(QUEUES.jobsHnDiscover, { userId, months } satisfies JobsHnDiscoverPayload);
    if (!id) throw new Error('HN discovery not queued');
    return { queued: true };
  }

  /** Add board sources found in HN "Who is hiring?" threads; new ones run right away. */
  async discoverHn({ userId, months }: JobsHnDiscoverPayload) {
    const { threads, tokens } = await hnBoardTokens(months);
    const userIds = userId ? [userId] : (await this.db.select({ id: users.id }).from(users)).map((u) => u.id);
    for (const uid of userIds) {
      if (!tokens.length) break;
      const added = await this.db
        .insert(jobSources)
        .values(tokens.map((t) => ({ ...t, userId: uid, origin: 'hn' as const })))
        .onConflictDoNothing()
        .returning({ id: jobSources.id });
      for (const r of added) await this.enqueue(r.id);
      this.log.log(`HN discovery (${threads.join('; ')}): ${tokens.length} boards found, ${added.length} new for user ${uid}`);
    }
  }

  private async preferredTitles(userId: string) {
    const prefs = (await this.profile.get(userId)).preferences?.data as SectionData<'preferences'> | undefined;
    return prefs?.titles ?? [];
  }

  private async enqueueAll() {
    const rows = await this.db.select({ id: jobSources.id }).from(jobSources).where(eq(jobSources.enabled, true));
    for (const r of rows) await this.enqueue(r.id);
  }

  /** One pg-boss job per source: a failing source can't block the others (Invariant 9). */
  private async enqueue(sourceId: string) {
    const jobId = await this.boss.send(QUEUES.jobsDiscover, { sourceId } satisfies JobsDiscoverPayload);
    if (!jobId) throw new Error('Discovery job not queued');
  }

  async runSource(sourceId: string) {
    const [src] = await this.db.select().from(jobSources).where(eq(jobSources.id, sourceId));
    if (!src?.enabled) return;
    try {
      const raw = await ADAPTERS[src.kind].fetchJobs(src.token);
      const titles = await this.preferredTitles(src.userId);
      const keep = titleFilter(titles);
      const kept = raw.filter((j) => keep(j.title));
      const r = await this.upsertJobs(src.userId, src.kind, kept);
      await this.queueMatches(r.ids);
      this.log.log(`source ${src.kind}/${src.token}: ${raw.length} listed, ${kept.length} kept by title filter; ${r.new} new, ${r.updated} updated, ${r.duplicates} duplicates, ${r.invalid} invalid`);
      await this.db
        .update(jobSources)
        .set({ lastRunAt: new Date(), lastStatus: 'ok', lastError: null, lastCount: raw.length, lastKept: titles.length ? kept.length : null })
        .where(eq(jobSources.id, sourceId));
      // job output → visible in run history (/automation)
      return { status: 'ok', source: `${src.kind}/${src.token}`, listed: raw.length, kept: kept.length, new: r.new };
    } catch (e) {
      // swallow: no pg-boss retry storm; next scheduled run tries again
      const error = e instanceof Error ? e.message : String(e);
      this.log.warn(`source ${src.kind}/${src.token} failed: ${error}`);
      await this.db.update(jobSources).set({ lastRunAt: new Date(), lastStatus: 'failed', lastError: error.slice(0, 500) }).where(eq(jobSources.id, sourceId));
      // notify on the transition only: a dead board would otherwise alert every 6 h
      if (src.lastStatus !== 'failed') await notify(this.db, src.userId, 'discovery_failed', `Job source ${src.kind}/${src.token} failed: ${error.slice(0, 150)}`, '/jobs');
      return { status: 'failed', source: `${src.kind}/${src.token}`, error: error.slice(0, 500) };
    }
  }
}
