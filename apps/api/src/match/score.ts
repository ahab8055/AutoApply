import { MATCH_CRITERIA, type MatchAnalysis, type MatchClass, type MatchCriterion, type Profile } from '@autoapply/shared';

// personal + links are PII the matcher doesn't need: never sent to the LLM
const PROFILE_SECTIONS = ['summary', 'skills', 'experience', 'education', 'certifications', 'projects', 'preferences'] as const;

const clamp = (n: number) => (Number.isFinite(n) ? Math.min(100, Math.max(0, n)) : 0);

/** Weighted 0–100 total from per-criterion LLM scores (PRD §5.5). */
export function weightedScore(criteria: MatchAnalysis['criteria']): number {
  let total = 0;
  for (const [k, { weight }] of Object.entries(MATCH_CRITERIA)) total += clamp(criteria[k as MatchCriterion].score) * weight;
  return Math.round(total / 100);
}

export function classify(score: number): MatchClass {
  return score >= 85 ? 'strong' : score >= 70 ? 'good' : 'low';
}

/** Profile data the matcher may see, or null when there is nothing to match against. */
export function pickProfile(p: Profile) {
  const data = Object.fromEntries(PROFILE_SECTIONS.filter((k) => p[k]).map((k) => [k, p[k]!.data]));
  const skills = (data.skills as { technical?: unknown[] } | undefined)?.technical?.length ?? 0;
  const exp = (data.experience as { items?: unknown[] } | undefined)?.items?.length ?? 0;
  return skills || exp ? data : null;
}
