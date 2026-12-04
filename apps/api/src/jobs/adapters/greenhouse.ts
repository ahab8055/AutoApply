import { blankJob, fetchJson, htmlToText, workModeFrom, type RawJob, type SourceAdapter } from './types';

// Public Job Board API, built for embedding boards: https://developers.greenhouse.io/job-board.html
type GhJob = {
  id: number;
  title: string;
  absolute_url: string;
  company_name?: string;
  location?: { name?: string };
  content?: string;
  first_published?: string | null;
  updated_at?: string;
};

export function mapGreenhouse(j: GhJob, token: string): RawJob {
  const location = j.location?.name ?? '';
  return {
    ...blankJob,
    externalId: String(j.id),
    url: j.absolute_url,
    applyUrl: j.absolute_url,
    title: j.title,
    company: j.company_name || token,
    location,
    workMode: workModeFrom(location),
    description: htmlToText(j.content ?? ''),
    publishedAt: j.first_published ?? j.updated_at ?? '',
  };
}

const API = 'https://boards-api.greenhouse.io/v1/boards';

export const greenhouse: SourceAdapter = {
  kind: 'greenhouse',
  async fetchJobs(token) {
    const { jobs } = await fetchJson<{ jobs: GhJob[] }>(`${API}/${encodeURIComponent(token)}/jobs?content=true`);
    return jobs.map((j) => mapGreenhouse(j, token));
  },
  matchUrl(u) {
    const m = /(^|\.)greenhouse\.io$/.test(u.hostname) && u.pathname.match(/^\/([\w-]+)\/jobs\/(\d+)/);
    return m ? { token: m[1].toLowerCase(), id: m[2] } : null;
  },
  async fetchOne(token, id) {
    return mapGreenhouse(await fetchJson<GhJob>(`${API}/${encodeURIComponent(token)}/jobs/${id}`), token);
  },
};
