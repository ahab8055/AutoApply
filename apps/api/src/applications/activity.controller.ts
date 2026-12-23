import { Controller, Get, Inject, Req } from '@nestjs/common';
import type { Activity } from '@autoapply/shared';
import { and, count, desc, eq, inArray } from 'drizzle-orm';
import type { AuthedRequest } from '../auth/session.guard';
import { AutomationService } from '../automation/automation.service';
import { DB, type Db } from '../db/db';
import { applicationEvents, applications, jobMatches, jobs, tailoredResumes } from '../db/schema';
import { AUTO_SUBMIT_EVERY_MIN, SubmitService } from '../submit/submit.service';
import { PIPELINE_EVERY_MIN, PipelineService } from './pipeline.service';

/** Next run of a "*\/N * * * *" cron. */
export const nextTick = (everyMin: number, now = new Date()) => {
  const d = new Date(now);
  d.setSeconds(0, 0);
  d.setMinutes(Math.floor(d.getMinutes() / everyMin) * everyMin + everyMin);
  return d.toISOString();
};

// Keep the original text for existing clients. Job names can contain ": " too.
export function recentEventText(e: { title: string; company: string; kind: string; detail: string }) {
  const prefix = `${e.title} @ ${e.company}: `;
  const text = prefix + e.detail;
  return e.kind === 'status' ? { text, statusDetailStart: prefix.length } : { text };
}

/** Live "what is happening" for the dashboard (polled every few seconds). Read-only. */
@Controller('activity')
export class ActivityController {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly automation: AutomationService,
    private readonly submits: SubmitService,
    private readonly pipeline: PipelineService,
  ) {}

  @Get()
  async get(@Req() req: AuthedRequest): Promise<Activity> {
    const u = req.user.id;
    const [st, submitting, tailoring, [{ matching }], counts, events] = await Promise.all([
      this.automation.state(),
      this.db.select({ title: jobs.title, company: jobs.company, jobId: jobs.id }).from(applications).innerJoin(jobs, eq(jobs.id, applications.jobId)).where(and(eq(applications.userId, u), eq(applications.status, 'submitting'))),
      this.db.select({ title: jobs.title, company: jobs.company, jobId: jobs.id }).from(tailoredResumes).innerJoin(jobs, eq(jobs.id, tailoredResumes.jobId)).where(and(eq(tailoredResumes.userId, u), eq(tailoredResumes.status, 'pending'))),
      this.db.select({ matching: count() }).from(jobMatches).where(and(eq(jobMatches.userId, u), eq(jobMatches.status, 'pending'))),
      this.db.select({ status: applications.status, n: count() }).from(applications).where(and(eq(applications.userId, u), inArray(applications.status, ['ready', 'needs_review', 'needs_user']))).groupBy(applications.status),
      this.db
        .select({ at: applicationEvents.at, kind: applicationEvents.kind, detail: applicationEvents.detail, title: jobs.title, company: jobs.company, jobId: jobs.id })
        .from(applicationEvents)
        .innerJoin(applications, eq(applications.id, applicationEvents.applicationId))
        .innerJoin(jobs, eq(jobs.id, applications.jobId))
        .where(eq(applications.userId, u))
        .orderBy(desc(applicationEvents.at))
        .limit(12),
    ]);
    const n = (s: string) => counts.find((c) => c.status === s)?.n ?? 0;
    const seen = this.submits.extensionSeen.get(u);
    const recent = [
      ...events.map((e) => ({ at: e.at.toISOString(), ...recentEventText(e), jobId: e.jobId })),
      ...this.pipeline.log10.map((e) => ({ at: e.at.toISOString(), text: e.text, jobId: e.jobId })),
    ]
      .sort((a, b) => b.at.localeCompare(a.at))
      .slice(0, 12);
    return {
      paused: st.paused,
      autoSubmit: st.autoSubmit,
      extensionSeenAt: seen?.toISOString() ?? null,
      now: [
        ...submitting.map((j) => ({ kind: 'submitting' as const, text: `Filling the form in Chrome: ${j.title} @ ${j.company}`, jobId: j.jobId })),
        ...tailoring.map((j) => ({ kind: 'tailoring' as const, text: `Tailoring resume: ${j.title} @ ${j.company}`, jobId: j.jobId })),
        ...(matching ? [{ kind: 'matching' as const, text: `Scoring ${matching} new job${matching > 1 ? 's' : ''} against your profile`, jobId: null }] : []),
      ],
      waiting: { ready: n('ready'), review: n('needs_review'), needsYou: n('needs_user') },
      pipeline: { lastRunAt: this.pipeline.lastRun?.at.toISOString() ?? null, lastResult: this.pipeline.lastRun?.result ?? null, nextRunAt: nextTick(PIPELINE_EVERY_MIN) },
      nextSubmitAt: nextTick(AUTO_SUBMIT_EVERY_MIN),
      recent,
    };
  }
}
