import { jobSourceInputSchema, type JobSourceInput } from '@autoapply/shared';
import { decode, fetchJson } from './adapters/types';

// Board links in "Who is hiring?" comments → source tokens. Comment text is untrusted: only the regex-captured
// token is used, and it must pass jobSourceInputSchema (ADR 0005).
const PATTERNS: [JobSourceInput['kind'], RegExp][] = [
  ['greenhouse', /\b(?:boards|job-boards)(?:\.eu)?\.greenhouse\.io\/(?:embed\/job_board\?for=)?([\w-]+)/gi],
  ['lever', /\bjobs\.lever\.co\/([\w-]+)/gi],
  ['ashby', /\bjobs\.ashbyhq\.com\/([\w-]+)/gi],
];
// path segments that aren't company tokens
const NOT_TOKENS = new Set(['embed', 'jobs', 'api', 'v1']);

export function extractBoardTokens(html: string): JobSourceInput[] {
  const text = decode(decode(html));
  const seen = new Map<string, JobSourceInput>();
  for (const [kind, re] of PATTERNS) {
    for (const m of text.matchAll(re)) {
      const parsed = jobSourceInputSchema.safeParse({ kind, token: m[1] });
      if (parsed.success && !NOT_TOKENS.has(parsed.data.token)) seen.set(`${kind}/${parsed.data.token}`, parsed.data);
    }
  }
  return [...seen.values()];
}

const ALGOLIA = 'https://hn.algolia.com/api/v1';
type Hit = { objectID: string; title: string; created_at: string };
type Item = { children?: { text?: string | null }[] };

/** Board tokens from the newest `months` "Ask HN: Who is hiring?" threads (official HN Algolia API). */
export async function hnBoardTokens(months: number) {
  const { hits } = await fetchJson<{ hits: Hit[] }>(`${ALGOLIA}/search_by_date?tags=story,author_whoishiring&hitsPerPage=20`);
  const threads = hits.filter((h) => /^Ask HN: Who is hiring\?/i.test(h.title)).slice(0, months);
  const tokens = new Map<string, JobSourceInput>();
  for (const t of threads) {
    const item = await fetchJson<Item>(`${ALGOLIA}/items/${t.objectID}`);
    // top-level comments are the job posts
    for (const c of item.children ?? []) for (const s of extractBoardTokens(c.text ?? '')) tokens.set(`${s.kind}/${s.token}`, s);
  }
  return { threads: threads.map((t) => t.title), tokens: [...tokens.values()] };
}
