import type { Job } from '@autoapply/shared';
import { blankJob, fetchJson, htmlToText, type RawJob, type SourceAdapter } from './types';

// Public Postings API: https://github.com/lever/postings-api
type LeverPosting = {
  id: string;
  text: string;
  hostedUrl: string;
  applyUrl?: string;
  createdAt?: number;
  workplaceType?: string;
  categories?: { commitment?: string; location?: string };
  descriptionPlain?: string;
  lists?: { text: string; content: string }[];
  additionalPlain?: string;
  salaryRange?: { currency?: string; min?: number; max?: number };
};

const MODES: Record<string, Job['workMode']> = { remote: 'remote', hybrid: 'hybrid', onsite: 'onsite' };

export function mapLever(p: LeverPosting, token: string): RawJob {
  const lists = (p.lists ?? []).map((l) => `${l.text}\n${htmlToText(l.content)}`);
  return {
    ...blankJob,
    externalId: p.id,
    url: p.hostedUrl,
    applyUrl: p.applyUrl ?? p.hostedUrl,
    title: p.text,
    company: token, // Lever postings carry no company name
    location: p.categories?.location ?? '',
    workMode: MODES[p.workplaceType ?? ''] ?? 'unknown',
    employmentType: p.categories?.commitment ?? '',
    salaryMin: p.salaryRange?.min ?? null,
    salaryMax: p.salaryRange?.max ?? null,
    currency: p.salaryRange?.currency ?? '',
    description: [p.descriptionPlain, ...lists, p.additionalPlain].filter(Boolean).join('\n\n').trim(),
    publishedAt: p.createdAt ? new Date(p.createdAt).toISOString() : '',
  };
}

const API = 'https://api.lever.co/v0/postings';

export const lever: SourceAdapter = {
  kind: 'lever',
  async fetchJobs(token) {
    const posts = await fetchJson<LeverPosting[]>(`${API}/${encodeURIComponent(token)}?mode=json`);
    return posts.map((p) => mapLever(p, token));
  },
  matchUrl(u) {
    const m = u.hostname === 'jobs.lever.co' && u.pathname.match(/^\/([\w-]+)\/([0-9a-f-]{36})/i);
    return m ? { token: m[1].toLowerCase(), id: m[2].toLowerCase() } : null;
  },
  async fetchOne(token, id) {
    return mapLever(await fetchJson<LeverPosting>(`${API}/${encodeURIComponent(token)}/${id}?mode=json`), token);
  },
};
