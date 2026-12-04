import type { Job, JobSourceKind } from '@autoapply/shared';

/** A job as a source returns it: normalized fields + identity. */
export type RawJob = Job & { externalId: string; url: string };

export interface SourceAdapter {
  kind: JobSourceKind;
  fetchJobs(token: string): Promise<RawJob[]>;
  /** parse a single-job URL from this source, or null if it isn't one */
  matchUrl(url: URL): { token: string; id: string } | null;
  fetchOne(token: string, id: string): Promise<RawJob>;
}

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
export function decode(s: string) {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) =>
    e[0] === '#' ? String.fromCodePoint(e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : Number(e.slice(1))) : (ENTITIES[e.toLowerCase()] ?? m),
  );
}

/** HTML (possibly entity-encoded, as Greenhouse sends it) → readable plain text. */
export function htmlToText(html: string) {
  return decode(
    decode(html)
      .replace(/<li[^>]*>/gi, '\n- ')
      .replace(/<br\s*\/?>|<\/(p|div|ul|ol|h[1-6])>/gi, '\n')
      .replace(/<[^>]+>/g, ''),
  )
    .replace(/[ \t\u00a0]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/\n+- /g, '\n- ')
    .trim();
}

export function workModeFrom(text: string): Job['workMode'] {
  return /\bremote\b/i.test(text) ? 'remote' : /\bhybrid\b/i.test(text) ? 'hybrid' : 'unknown';
}

// Board payloads run to several MB; the network here is slow (Gotchas).
export async function fetchJson<T>(url: string): Promise<T> {
  const res = await fetch(url, { signal: AbortSignal.timeout(90_000), headers: { accept: 'application/json' } });
  if (!res.ok) throw new Error(`${new URL(url).host} returned ${res.status}`);
  return (await res.json()) as T;
}

export const blankJob = { employmentType: '', salaryMin: null, salaryMax: null, currency: '', skills: [], experience: '', seniority: '' } satisfies Partial<Job>;
