import type { DetectedField } from '@autoapply/shared';
import { ashby } from '../jobs/adapters/ashby';
import { greenhouse } from '../jobs/adapters/greenhouse';
import { fetchAshbyForm } from './ashby-form';
import { fetchGreenhouseForm } from './greenhouse-form';

export type Ats = 'greenhouse' | 'ashby';
export type AtsRef = { ats: Ats; applyUrl: string; fetchForm: () => Promise<DetectedField[]> };

/** Supported application forms (ADR 0007, 0011). Null = this job can't be detected or submitted. */
export function atsOf(job: { source: string; url: string }): AtsRef | null {
  const u = new URL(job.url);
  if (job.source === 'greenhouse') {
    const r = greenhouse.matchUrl(u);
    return r && { ats: 'greenhouse', applyUrl: `https://job-boards.greenhouse.io/${r.token}/jobs/${r.id}`, fetchForm: () => fetchGreenhouseForm(r.token, r.id) };
  }
  if (job.source === 'ashby') {
    const r = ashby.matchUrl(u);
    return r && { ats: 'ashby', applyUrl: `https://jobs.ashbyhq.com/${encodeURIComponent(r.token)}/${r.id}/application`, fetchForm: () => fetchAshbyForm(r.token, r.id) };
  }
  return null;
}
