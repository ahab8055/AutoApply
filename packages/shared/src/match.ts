import { z } from 'zod';

/** PRD §5.5 weights (sum 100). Total + class are computed in code, never by the LLM. */
export const MATCH_CRITERIA = {
  skills: { label: 'Skills', weight: 30 },
  experience: { label: 'Experience', weight: 25 },
  responsibilities: { label: 'Responsibilities', weight: 20 },
  seniority: { label: 'Seniority', weight: 10 },
  location: { label: 'Work arrangement & location', weight: 10 },
  other: { label: 'Other preferences', weight: 5 },
} as const;
export type MatchCriterion = keyof typeof MATCH_CRITERIA;

const criterion = z.object({ score: z.number(), reason: z.string().max(1000) });
const list = z.array(z.string().max(200)).max(50);

// All fields required: doubles as the LLM schema (strict structured output, see profile.ts).
export const matchLlmSchema = z.object({
  criteria: z.object({
    skills: criterion,
    experience: criterion,
    responsibilities: criterion,
    seniority: criterion,
    location: criterion,
    other: criterion,
  }),
  matchingSkills: list,
  missingSkills: list,
  experience: z.string().max(1000),
  locationFit: z.string().max(1000),
  summary: z.string().max(2000),
});
export type MatchAnalysis = z.infer<typeof matchLlmSchema>;

export type MatchClass = 'strong' | 'good' | 'low';
export const MATCH_CLASS_LABELS: Record<MatchClass, string> = { strong: 'Strong Match', good: 'Good Match', low: 'Low Match' };
export type MatchStatus = 'pending' | 'done' | 'failed';
