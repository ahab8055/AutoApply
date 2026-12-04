import { z } from 'zod';
import type { MatchClass, MatchStatus } from './match';
import type { TailorStatus } from './tailor';

// All fields required ('' / [] / null when unknown): doubles as the LLM schema (see profile.ts).
const str = z.string().max(500);

export const WORK_MODES = ['remote', 'hybrid', 'onsite', 'unknown'] as const;

/** Normalized job (PRD §5.4). Same shape from every source. */
export const jobSchema = z.object({
  title: str,
  company: str,
  description: z.string().max(100_000),
  location: str,
  workMode: z.enum(WORK_MODES),
  employmentType: str,
  salaryMin: z.number().nullable(),
  salaryMax: z.number().nullable(),
  currency: str,
  skills: z.array(z.string().max(200)).max(100),
  experience: str,
  seniority: str,
  /** ISO date/time if known, else '' */
  publishedAt: str,
  applyUrl: z.string().max(2000),
});
export type Job = z.infer<typeof jobSchema>;

/** 'apply': user clicked AutoApply on a job page (ADR 0017) → pipeline applies regardless of match score */
export const JOB_TRIAGE = ['new', 'saved', 'ignored', 'apply'] as const;
export type JobTriage = (typeof JOB_TRIAGE)[number];
export const jobTriageSchema = z.object({ triage: z.enum(JOB_TRIAGE) });

export const JOB_SOURCE_KINDS = ['greenhouse', 'lever', 'ashby'] as const;
export type JobSourceKind = (typeof JOB_SOURCE_KINDS)[number];
/** linkedin/indeed: jobs the user sent from those sites via the Chrome extension (ADR 0014). */
export type JobOrigin = JobSourceKind | 'manual' | 'linkedin' | 'indeed' | 'careerhound' | 'yc';

export const jobSourceInputSchema = z.object({
  kind: z.enum(JOB_SOURCE_KINDS),
  // board token / company slug as it appears in the board URL
  token: z.string().trim().toLowerCase().regex(/^[a-z0-9][a-z0-9-_]{0,99}$/, 'Board token: letters, digits, - or _'),
});
export type JobSourceInput = z.infer<typeof jobSourceInputSchema>;

const httpUrl = z.string().trim().url().max(2000).refine((u) => /^https?:\/\//i.test(u), 'Must be an http(s) URL');

export const manualImportSchema = z.object({
  url: httpUrl,
  /** pasted job text; required unless url is a Greenhouse/Lever job link */
  text: z.string().max(100_000).default(''),
});
export type ManualImportInput = z.input<typeof manualImportSchema>;

export type JobSource = {
  id: string;
  kind: JobSourceKind;
  token: string;
  enabled: boolean;
  lastRunAt: string | null;
  lastStatus: 'ok' | 'failed' | null;
  lastError: string | null;
  lastCount: number | null;
  /** jobs that passed the title filter on the last run; null = no filter set */
  lastKept: number | null;
  origin: JobSourceOrigin;
};
export type JobSourceOrigin = 'manual' | 'hn';

export type JobRecord = Job & {
  id: string;
  source: JobOrigin;
  externalId: string;
  url: string;
  duplicateOfId: string | null;
  triage: JobTriage;
  discoveredAt: string;
  lastSeenAt: string;
  matchStatus: MatchStatus | null;
  matchScore: number | null;
  matchClass: MatchClass | null;
  matchError: string | null;
  matchingSkills: string[] | null;
  missingSkills: string[] | null;
  tailorStatus: TailorStatus | null;
};
