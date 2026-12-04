import type { AppEventKind, ApplicationStatus, NotificationKind, DetectedField, FieldValue, FormField, JobOrigin, JobTriage, Job, JobSourceKind, JobSourceOrigin, MatchAnalysis, MatchClass, MatchStatus, QuestionKey, ResumeExtraction, ResumeStatus, ReviewStatus, SavedAnswer, SectionKey, TailoredResume, TailorStatus } from '@autoapply/shared';
import { type AnyPgColumn, boolean, customType, date, doublePrecision, index, integer, jsonb, pgTable, primaryKey, text, timestamp, unique, uuid } from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';

/**
 * jsonb holding a bare string/array (an answer value). drizzle's jsonb JSON.parses any string it reads, but pg already
 * parsed it, so "0" or "5371152009" came back as numbers and broke the submit payload (Gotchas 2026-11-26).
 */
const jsonValue = customType<{ data: FieldValue; driverData: unknown }>({
  dataType: () => 'jsonb',
  toDriver: (v) => JSON.stringify(v),
  fromDriver: (v) => (typeof v === 'string' && /^["\[]/.test(v) ? JSON.parse(v) : v) as FieldValue,
});

export const users = pgTable('users', {
  id: uuid('id').primaryKey().defaultRandom(),
  email: text('email').notNull().unique(),
  passwordHash: text('password_hash').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const sessions = pgTable('sessions', {
  id: uuid('id').primaryKey().defaultRandom(),
  userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  // sha256 of the cookie token; raw token never stored
  tokenHash: text('token_hash').notNull().unique(),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

const userId = () => uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' });
const updatedAt = () => timestamp('updated_at', { withTimezone: true }).notNull().defaultNow();

export const profileSections = pgTable(
  'profile_sections',
  {
    userId: userId(),
    section: text('section').$type<SectionKey>().notNull(),
    data: jsonb('data').notNull(),
    verified: boolean('verified').notNull().default(false),
    source: text('source').$type<'manual' | 'resume'>().notNull(),
    updatedAt: updatedAt(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.section] })],
);

/** Immutable once written, except extraction status/result. Latest version = master resume. */
export const resumeVersions = pgTable(
  'resume_versions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: userId(),
    version: integer('version').notNull(),
    filename: text('filename').notNull(),
    mimeType: text('mime_type').notNull(),
    sizeBytes: integer('size_bytes').notNull(),
    sha256: text('sha256').notNull(),
    storageKey: text('storage_key').notNull(),
    text: text('text').notNull(),
    status: text('status').$type<ResumeStatus>().notNull().default('pending'),
    error: text('error'),
    extracted: jsonb('extracted').$type<ResumeExtraction>(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [unique().on(t.userId, t.version)],
);

export const savedAnswers = pgTable('saved_answers', {
  id: uuid('id').primaryKey().defaultRandom(),
  userId: userId(),
  questionKey: text('question_key').$type<QuestionKey>().notNull(),
  question: text('question').notNull(),
  answer: jsonb('answer').$type<SavedAnswer['answer']>().notNull(),
  verified: boolean('verified').notNull().default(false),
  sensitive: boolean('sensitive').notNull().default(false),
  /** other wordings of this question that reuse the answer (LLM-matched once, ADR 0015) */
  aliases: text('aliases').array().notNull().default(sql`'{}'::text[]`),
  updatedAt: updatedAt(),
});

/** Configured public job boards (Greenhouse/Lever), one discovery job each (ADR 0003). */
export const jobSources = pgTable(
  'job_sources',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: userId(),
    kind: text('kind').$type<JobSourceKind>().notNull(),
    token: text('token').notNull(),
    enabled: boolean('enabled').notNull().default(true),
    lastRunAt: timestamp('last_run_at', { withTimezone: true }),
    lastStatus: text('last_status').$type<'ok' | 'failed'>(),
    lastError: text('last_error'),
    lastCount: integer('last_count'),
    lastKept: integer('last_kept'),
    /** 'hn' = found in an HN "Who is hiring?" thread (ADR 0005) */
    origin: text('origin').$type<JobSourceOrigin>().notNull().default('manual'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [unique().on(t.userId, t.kind, t.token)],
);

export const jobs = pgTable(
  'jobs',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: userId(),
    source: text('source').$type<JobOrigin>().notNull(),
    externalId: text('external_id').notNull(),
    /** original job URL, never rewritten (PRD §4) */
    url: text('url').notNull(),
    title: text('title').notNull(),
    company: text('company').notNull(),
    description: text('description').notNull(),
    location: text('location').notNull(),
    workMode: text('work_mode').$type<Job['workMode']>().notNull(),
    employmentType: text('employment_type').notNull(),
    salaryMin: doublePrecision('salary_min'),
    salaryMax: doublePrecision('salary_max'),
    currency: text('currency').notNull(),
    skills: jsonb('skills').$type<string[]>().notNull(),
    experience: text('experience').notNull(),
    seniority: text('seniority').notNull(),
    publishedAt: text('published_at').notNull(),
    applyUrl: text('apply_url').notNull(),
    /** normalized company|title|location for cross-source dedupe */
    dedupeKey: text('dedupe_key').notNull(),
    /** user triage (PRD §5.6): untouched by re-discovery */
    triage: text('triage').$type<JobTriage>().notNull().default('new'),
    duplicateOfId: uuid('duplicate_of_id').references((): AnyPgColumn => jobs.id, { onDelete: 'set null' }),
    discoveredAt: timestamp('discovered_at', { withTimezone: true }).notNull().defaultNow(),
    lastSeenAt: timestamp('last_seen_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [unique().on(t.userId, t.source, t.externalId), index().on(t.userId, t.dedupeKey)],
);

/** AI match per job (PRD §5.5, ADR 0004). input_hash = job + profile + model; same hash → no re-score. */
export const jobMatches = pgTable('job_matches', {
  jobId: uuid('job_id').primaryKey().references(() => jobs.id, { onDelete: 'cascade' }),
  userId: userId(),
  status: text('status').$type<MatchStatus>().notNull(),
  score: integer('score'),
  classification: text('classification').$type<MatchClass>(),
  analysis: jsonb('analysis').$type<MatchAnalysis>(),
  inputHash: text('input_hash'),
  model: text('model'),
  error: text('error'),
  updatedAt: updatedAt(),
});

/** Tailored resume per job (PRD §5.3, ADR 0006). One per job; regenerate overwrites. */
export const tailoredResumes = pgTable('tailored_resumes', {
  jobId: uuid('job_id').primaryKey().references(() => jobs.id, { onDelete: 'cascade' }),
  userId: userId(),
  status: text('status').$type<TailorStatus>().notNull(),
  content: jsonb('content').$type<TailoredResume>(),
  /** validator findings of the last rejected attempt */
  violations: jsonb('violations').$type<string[]>(),
  error: text('error'),
  model: text('model'),
  updatedAt: updatedAt(),
});

/** One prepared application per job (Invariant 2, PRD §5.9, ADR 0008). `fields` = last form detection snapshot. */
export const applications = pgTable('applications', {
  id: uuid('id').primaryKey().defaultRandom(),
  userId: userId(),
  jobId: uuid('job_id').notNull().unique().references(() => jobs.id, { onDelete: 'cascade' }),
  status: text('status').$type<ApplicationStatus>().notNull(),
  fields: jsonb('fields').$type<FormField[]>().notNull(),
  notes: text('notes').notNull().default(''),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: updatedAt(),
});

/** A field the user must decide (PRD §5.9). Answered/dismissed items survive re-prepare while the field is unchanged. */
export const reviewItems = pgTable(
  'review_items',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: userId(),
    applicationId: uuid('application_id').notNull().references(() => applications.id, { onDelete: 'cascade' }),
    fieldName: text('field_name').notNull(),
    field: jsonb('field').$type<DetectedField>().notNull(),
    suggested: jsonValue('suggested'),
    reason: text('reason').notNull(),
    status: text('status').$type<ReviewStatus>().notNull().default('pending'),
    answer: jsonValue('answer'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: updatedAt(),
  },
  (t) => [unique().on(t.applicationId, t.fieldName), index().on(t.userId, t.status)],
);

/**
 * Central daily limit (PRD §5.11, ADR 0009). One row per user per Asia/Karachi day, locked FOR UPDATE on reserve.
 * reserved + submitted + uncertain ≤ DAILY_LIMIT: unverified attempts keep their slot (Invariants 1, 5, 6).
 */
export const submissionDays = pgTable(
  'submission_days',
  {
    userId: userId(),
    day: date('day').notNull(),
    reserved: integer('reserved').notNull().default(0),
    submitted: integer('submitted').notNull().default(0),
    uncertain: integer('uncertain').notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.userId, t.day] })],
);

export type AttemptStatus = 'submitting' | 'verified' | 'released' | 'uncertain';

/** One row per Submit click. `day` = the quota day whose slot it holds. */
export const submissionAttempts = pgTable(
  'submission_attempts',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: userId(),
    applicationId: uuid('application_id').notNull().references(() => applications.id, { onDelete: 'cascade' }),
    day: date('day').notNull(),
    status: text('status').$type<AttemptStatus>().notNull().default('submitting'),
    detail: text('detail'),
    confirmation: text('confirmation'),
    /** the resume file that was uploaded (PRD §5.12 "submitted resume") */
    resumeFilename: text('resume_filename'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    finishedAt: timestamp('finished_at', { withTimezone: true }),
  },
  (t) => [index().on(t.applicationId), index().on(t.status)],
);

/** Global switch (PRD §5.14), single row id=1. Paused = no automation queue is fetched (ADR 0010). */
export const automationState = pgTable('automation_state', {
  id: integer('id').primaryKey().default(1),
  paused: boolean('paused').notNull().default(false),
  autoSubmit: boolean('auto_submit').notNull().default(false),
  updatedAt: updatedAt(),
});

/** Dashboard notifications (PRD §5.13). */
export const notifications = pgTable(
  'notifications',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: userId(),
    kind: text('kind').$type<NotificationKind>().notNull(),
    title: text('title').notNull(),
    link: text('link'),
    readAt: timestamp('read_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index().on(t.userId, t.createdAt)],
);

/** Application timeline (PRD §5.12). */
export const applicationEvents = pgTable(
  'application_events',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    applicationId: uuid('application_id').notNull().references(() => applications.id, { onDelete: 'cascade' }),
    kind: text('kind').$type<AppEventKind>().notNull(),
    detail: text('detail').notNull(),
    at: timestamp('at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index().on(t.applicationId, t.at)],
);
