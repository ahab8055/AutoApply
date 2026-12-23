import { z } from 'zod';

/** Phase 8 auto apply (PRD §5.10–5.11, ADR 0009). */
export const DAILY_LIMIT = 15;
export const QUOTA_TZ = 'Asia/Karachi';

const fieldValue = z.union([z.string(), z.array(z.string())]);

/** API → worker. Validated again by the worker (trust boundary between processes). */
export const submitPayloadSchema = z.object({
  attemptId: z.string().uuid(),
  ats: z.enum(['greenhouse', 'ashby']),
  applyUrl: z.string().url(),
  /** field name → value to fill (finalValues) */
  values: z.record(z.string(), fieldValue),
  /** every non-hidden field the API detected; the live DOM must have each one */
  fields: z.array(
    z.object({ name: z.string(), label: z.string(), type: z.string(), required: z.boolean(), options: z.array(z.object({ label: z.string(), value: z.string() })) }),
  ),
  /** worker refuses to start after this (ISO): the API sweep may already have given up on the attempt */
  startBy: z.string(),
  resume: z.object({ filename: z.string(), mimeType: z.string(), base64: z.string() }),
});
export type SubmitPayload = z.infer<typeof submitPayloadSchema>;

/**
 * Worker → API.
 * verified: confirmation seen. needs_user: stopped before clicking Submit (CAPTCHA, login, DOM mismatch, error).
 * uncertain: Submit clicked, no confirmation — may or may not have gone through.
 */
export const submitResultSchema = z.object({
  attemptId: z.string().uuid(),
  outcome: z.enum(['verified', 'needs_user', 'uncertain']),
  detail: z.string().max(2000),
  confirmation: z.string().max(2000).nullable(),
});
export type SubmitResult = z.infer<typeof submitResultSchema>;

export type SubmissionsToday = { day: string; submitted: number; inFlight: number; uncertain: number; limit: number };

/** Extension → API: answers the user typed into the live form during a handoff (ADR 0014). Field name → typed text / chosen option label. */
export const extensionAnswersSchema = z.object({
  attemptId: z.string().uuid(),
  answers: z.array(z.object({ fieldName: z.string().max(500), value: z.string().trim().min(1).max(5000) })).max(100),
});

/** Extension → API: jobs visible on a LinkedIn/Indeed/CareerHound/YC page the user chose to send. */
export const extensionJobsSchema = z.object({
  source: z.enum(['linkedin', 'indeed', 'careerhound', 'yc']),
  /** inline AutoApply button (ADR 0017): user wants this one job applied to, whatever its match score */
  apply: z.boolean().optional(),
  jobs: z
    .array(
      z.object({
        externalId: z.string().trim().min(1).max(200),
        title: z.string().trim().min(1).max(500),
        company: z.string().trim().min(1).max(500),
        location: z.string().trim().max(500),
        url: z.string().url().max(2000),
        description: z.string().max(100_000),
        /** company-site apply link when the page shows one (lets Greenhouse/Ashby jobs auto-apply) */
        applyUrl: z.string().max(2000),
      }),
    )
    .min(1)
    .max(100),
});
export type ExtensionJobs = z.infer<typeof extensionJobsSchema>;

/** GET /activity: live view of what automation is doing (ADR 0016). */
export type Activity = {
  paused: boolean;
  autoSubmit: boolean;
  /** last time the Chrome extension asked for work; null = not since the API started */
  extensionSeenAt: string | null;
  now: { kind: 'submitting' | 'tailoring' | 'matching'; text: string; jobId: string | null }[];
  waiting: { ready: number; review: number; needsYou: number };
  pipeline: { lastRunAt: string | null; lastResult: string | null; nextRunAt: string };
  nextSubmitAt: string;
  /** statusDetailStart is the UTF-16 index of a status event's detail in text, when present. */
  recent: { at: string; text: string; jobId: string; statusDetailStart?: number }[];
};
