import { createHash } from 'node:crypto';

/** Params that alone name the job on LinkedIn / Indeed / embedded Greenhouse; the rest of those URLs is search state. */
const JOB_ID = ['currentjobid', 'jk', 'vjk', 'gh_jid'];
/** Not `ref`: some sites use it for the job reference. */
const TRACKING = /^(utm_.*|gclid|fbclid|msclkid|gh_src|lever-source.*|referrer|source|src|trk|trackingid|from|tk)$/;

/**
 * Identity of a pasted posting: host + path + the query params that can name a job.
 * Unknown params are kept: a stray one only adds a row (dedupeKey links it), a dropped job id overwrites another job.
 */
export function manualExternalId(u: URL): string {
  // a param with no value can be the job id itself (?12345): keep it, case included
  const params = [...u.searchParams].map(([k, v]) => [v ? k.toLowerCase() : k, v]).filter(([k]) => !TRACKING.test(k));
  const ids = params.filter(([k, v]) => v && JOB_ID.includes(k));
  // LinkedIn names the job in currentJobId or the path, never in another param
  const onlyIds = ids.length > 0 || /(^|\.)linkedin\.com$/.test(u.hostname);
  const query = new URLSearchParams(onlyIds ? ids : params);
  query.sort();
  // no query left → same hash as before job ids were recognised, so stored jobs keep matching
  const suffix = query.size ? `?${query}` : '';
  return createHash('sha256').update(`${u.host.toLowerCase()}${u.pathname.replace(/\/+$/, '')}${suffix}`).digest('hex');
}
