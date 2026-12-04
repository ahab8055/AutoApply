import { z } from 'zod';

/** Application form detection (PRD §5.8, ADR 0007). */
export const FIELD_STATES = ['fillable', 'review', 'missing', 'unsupported', 'completed'] as const;
export type FieldState = (typeof FIELD_STATES)[number];

export type FormFieldType = 'text' | 'textarea' | 'file' | 'select' | 'multiselect' | 'hidden' | 'unknown';
export type FormFieldGroup = 'standard' | 'question' | 'location' | 'compliance' | 'demographic';

export type DetectedField = {
  /** form input name/id, used by the Phase 8 filler */
  name: string;
  label: string;
  type: FormFieldType;
  required: boolean;
  options: { label: string; value: string }[];
  group: FormFieldGroup;
};

export type FormField = DetectedField & {
  state: FieldState;
  confidence: number;
  value: string | string[] | null;
  /** where the value came from, e.g. `personal.email`, `answer:<id>`, `tailored_resume` */
  source: string | null;
  reason: string;
};

export type FormDetection = {
  jobId: string;
  fields: FormField[];
  counts: Record<FieldState, number>;
  /** required fields that are not fillable: the application can't proceed until these are resolved */
  blocking: number;
};

/**
 * Phase 8 (ADR 0009): submitting = slot reserved, browser running; submitted = confirmation verified;
 * uncertain = Submit clicked but not verified (slot kept, never retried); needs_user = stopped pre-submit (CAPTCHA/login/DOM mismatch).
 * Phase 9 (ADR 0010): interview / rejected / withdrawn are set by the user only.
 */
export type ApplicationStatus = 'needs_review' | 'ready' | 'submitting' | 'submitted' | 'uncertain' | 'needs_user' | ManualStatus;
export const MANUAL_STATUSES = ['interview', 'rejected', 'withdrawn'] as const;
export type ManualStatus = (typeof MANUAL_STATUSES)[number];
/** PRD §5.9 review statuses */
export type ReviewStatus = 'pending' | 'in_progress' | 'answered' | 'dismissed';
export type FieldValue = string | string[];

export type ReviewItem = {
  id: string;
  applicationId: string;
  fieldName: string;
  field: DetectedField;
  suggested: FieldValue | null;
  reason: string;
  status: ReviewStatus;
  answer: FieldValue | null;
  updatedAt: string;
};

export type Application = {
  id: string;
  jobId: string;
  status: ApplicationStatus;
  fields: FormField[];
  notes: string;
  updatedAt: string;
};

export const reviewAnswerSchema = z.object({
  value: z.union([z.string().trim().min(1).max(5000), z.array(z.string().max(500)).min(1).max(100)]),
  save: z.boolean(),
});
