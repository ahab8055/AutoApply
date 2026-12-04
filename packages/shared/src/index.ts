import { z } from 'zod';

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email(),
  password: z.string().min(1).max(200),
});
export type LoginInput = z.infer<typeof loginSchema>;

/** pg-boss queue names. Add new queues here so api + worker agree. */
export const QUEUES = {
  systemPing: 'system.ping',
  resumeExtract: 'resume.extract',
  jobsDiscover: 'jobs.discover',
  jobsDiscoverAll: 'jobs.discover-all',
  jobsMatch: 'jobs.match',
  jobsMatchSweep: 'jobs.match-sweep',
  jobsHnDiscover: 'jobs.hn-discover',
  resumeTailor: 'resume.tailor',
  applicationSubmit: 'application.submit',
  applicationResult: 'application.result',
  applicationsSweep: 'applications.sweep',
  applicationsAutoSubmit: 'applications.auto-submit',
  applicationsPipeline: 'applications.pipeline',
} as const;

/**
 * createQueue options. Applied only when a queue is first created, by whichever process starts first
 * (api or worker), so both must pass these. Changing them later needs updateQueue; policy never changes.
 */
export const QUEUE_OPTIONS: Partial<Record<string, { policy?: 'standard' | 'stately'; retryLimit?: number; retryDelay?: number; retryBackoff?: boolean }>> = {
  // one queued job per singletonKey (job id); LLM 429s retried with backoff
  [QUEUES.jobsMatch]: { policy: 'stately', retryLimit: 3, retryDelay: 120, retryBackoff: true },
  // user-triggered; failures shown to the user, who regenerates — no automatic retry
  [QUEUES.resumeTailor]: { policy: 'stately', retryLimit: 0 },
  // Invariant 6: a submission is never retried by the queue
  [QUEUES.applicationSubmit]: { policy: 'stately', retryLimit: 0 },
  // API-side DB write only; onResult is idempotent per attempt
  [QUEUES.applicationResult]: { retryLimit: 3, retryDelay: 30 },
};

export type SystemPingPayload = { requestedAt: string };
export type ResumeExtractPayload = { resumeId: string };
export type JobsDiscoverPayload = { sourceId: string };
export type JobsMatchPayload = { jobId: string };
export type ResumeTailorPayload = { jobId: string };
/** userId omitted = every user (monthly cron) */
export type JobsHnDiscoverPayload = { userId?: string; months: number };

export type ResumeStatus = 'pending' | 'done' | 'failed';
export type ResumeVersion = {
  id: string;
  version: number;
  filename: string;
  mimeType: string;
  sizeBytes: number;
  status: ResumeStatus;
  error: string | null;
  createdAt: string;
};

export * from './profile';
export * from './answers';
export * from './jobs';
export * from './match';
export * from './tailor';
export type SystemPingResult = { pong: true; handledAt: string; worker: string };
export * from './forms';
export * from './submit';
export * from './automation';
