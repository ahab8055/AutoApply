import type { Job } from '@autoapply/shared';
import { blankJob, fetchJson, htmlToText, type RawJob, type SourceAdapter } from './types';

// Public job board API: https://developers.ashbyhq.com/docs/public-job-posting-api
type Comp = { compensationType: string; currencyCode: string | null; minValue: number | null; maxValue: number | null };
type AshbyJob = {
  id: string;
  title: string;
  location?: string;
  workplaceType?: string;
  isRemote?: boolean;
  employmentType?: string;
  publishedAt?: string;
  jobUrl: string;
  applyUrl?: string;
  descriptionPlain?: string;
  descriptionHtml?: string;
  isListed?: boolean;
  compensation?: { summaryComponents?: Comp[] };
};

const MODES: Record<string, Job['workMode']> = { remote: 'remote', hybrid: 'hybrid', onsite: 'onsite' };
const TYPES: Record<string, string> = { FullTime: 'Full-time', PartTime: 'Part-time', Contract: 'Contract', Intern: 'Internship', Temporary: 'Temporary' };

export function mapAshby(j: AshbyJob, token: string): RawJob {
  const salary = j.compensation?.summaryComponents?.find((c) => c.compensationType === 'Salary');
  return {
    ...blankJob,
    externalId: j.id,
    url: j.jobUrl,
    applyUrl: j.applyUrl ?? j.jobUrl,
    title: j.title,
    company: token, // board API carries no company name
    location: j.location ?? '',
    workMode: MODES[(j.workplaceType ?? '').toLowerCase()] ?? (j.isRemote ? 'remote' : 'unknown'),
    employmentType: TYPES[j.employmentType ?? ''] ?? j.employmentType ?? '',
    salaryMin: salary?.minValue ?? null,
    salaryMax: salary?.maxValue ?? null,
    currency: salary?.currencyCode ?? '',
    description: (j.descriptionPlain || htmlToText(j.descriptionHtml ?? '')).trim(),
    publishedAt: j.publishedAt ?? '',
  };
}

const API = 'https://api.ashbyhq.com/posting-api/job-board';
const board = async (token: string) =>
  (await fetchJson<{ jobs: AshbyJob[] }>(`${API}/${encodeURIComponent(token)}?includeCompensation=true`)).jobs.filter((j) => j.isListed !== false);

export const ashby: SourceAdapter = {
  kind: 'ashby',
  async fetchJobs(token) {
    return (await board(token)).map((j) => mapAshby(j, token));
  },
  matchUrl(u) {
    const m = u.hostname === 'jobs.ashbyhq.com' && u.pathname.match(/^\/([\w.-]+)\/([0-9a-f-]{36})/i);
    return m ? { token: decodeURIComponent(m[1]).toLowerCase(), id: m[2].toLowerCase() } : null;
  },
  async fetchOne(token, id) {
    // no single-posting endpoint: find it on the board
    const j = (await board(token)).find((x) => x.id.toLowerCase() === id);
    if (!j) throw new Error('job not found on board');
    return mapAshby(j, token);
  },
};
