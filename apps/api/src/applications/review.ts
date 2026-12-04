import type { ManualStatus, ApplicationStatus, DetectedField, FieldValue, FormField, ReviewItem, SavedAnswerInput } from '@autoapply/shared';
import { guessKey } from '../forms/map-fields';

export type PlanItem = Pick<ReviewItem, 'id' | 'fieldName' | 'field' | 'status' | 'answer'>;

/** PRD §5.9 triggers: uncertain mapping, or required info we don't have. */
export function needsReview(f: FormField) {
  return f.state === 'review' || (f.required && f.type !== 'hidden' && (f.state === 'missing' || f.state === 'unsupported'));
}

export function detected({ name, label, type, required, options, group }: FormField): DetectedField {
  return { name, label, type, required, options, group };
}

const sameField = (a: DetectedField, b: DetectedField) =>
  a.label === b.label && a.type === b.type && a.required === b.required && JSON.stringify(a.options) === JSON.stringify(b.options);
const decided = (i: PlanItem) => i.status === 'answered' || i.status === 'dismissed';

/**
 * Re-prepare: the user's decision beats the mapping while the question is unchanged.
 * A changed question (label/type/options) invalidates the old answer.
 */
export function planReview(fields: FormField[], existing: PlanItem[]) {
  const byName = new Map(fields.map((f) => [f.name, f]));
  const kept = new Set<string>();
  const removeIds: string[] = [];
  for (const i of existing) {
    const f = byName.get(i.fieldName);
    if (f && sameField(f, i.field) && (decided(i) || needsReview(f))) kept.add(i.fieldName);
    else removeIds.push(i.id);
  }
  return { create: fields.filter((f) => needsReview(f) && !kept.has(f.name)), removeIds };
}

/** Error message, or null when `v` is a valid answer for this field. */
export function validateAnswer(f: DetectedField, v: FieldValue): string | null {
  const opts = new Set(f.options.map((o) => o.value));
  switch (f.type) {
    case 'text':
    case 'textarea':
      return typeof v === 'string' ? null : 'Expected text';
    case 'select':
      return typeof v === 'string' && opts.has(v) ? null : 'Pick one of the options';
    case 'multiselect':
      return Array.isArray(v) && new Set(v).size === v.length && v.every((x) => opts.has(x)) ? null : 'Pick from the options';
    default:
      return `A ${f.type} field can't be answered here`;
  }
}

/** Values Phase 8 will fill: fillable mappings, overridden by the user's answers. Dismissed = left blank. */
export function finalValues(fields: FormField[], items: PlanItem[]): Record<string, FieldValue> {
  const out: Record<string, FieldValue> = {};
  for (const f of fields) if (f.state === 'fillable' && f.value !== null) out[f.name] = f.value;
  for (const i of items) {
    if (i.status === 'answered' && i.answer !== null) out[i.fieldName] = i.answer;
    if (i.status === 'dismissed') delete out[i.fieldName];
  }
  return out;
}

export function applicationStatus(fields: FormField[], items: PlanItem[]): ApplicationStatus {
  if (items.some((i) => i.status === 'pending' || i.status === 'in_progress')) return 'needs_review';
  const v = finalValues(fields, items);
  return fields.every((f) => !f.required || f.type === 'hidden' || f.name in v) ? 'ready' : 'needs_review';
}

/** Reusable answer keyed by the exact question text (map-fields reuses on exact wording only). Null = can't be stored. */
export function toSavedAnswer(f: DetectedField, v: FieldValue): SavedAnswerInput | null {
  const base = {
    questionKey: guessKey(f.label) ?? 'other',
    question: f.label,
    verified: true,
    sensitive: f.group === 'compliance' || f.group === 'demographic',
  } as const;
  if ((f.type === 'text' || f.type === 'textarea') && typeof v === 'string') return { ...base, answer: { type: 'text', value: v } };
  // stored as the option label (text): fitAnswer matches labels, and option lists can exceed the select type's 100 cap
  const label = f.options.find((o) => o.value === v)?.label;
  if (f.type === 'select' && label) return { ...base, answer: { type: 'text', value: label } };
  // shortcut: saved answers hold one select value, so multiselect answers aren't reusable; add a multi type if it matters
  return null;
}

const AFTER_SUBMIT: ApplicationStatus[] = ['submitted', 'interview', 'rejected', 'withdrawn'];
const NOT_SENT: ApplicationStatus[] = ['needs_review', 'ready', 'needs_user'];

/** Manual statuses (PRD §5.12): outcomes only after a verified submit; withdrawing also before sending. Never during/uncertain. */
export function canSetManual(from: ApplicationStatus, to: ManualStatus) {
  return AFTER_SUBMIT.includes(from) || (to === 'withdrawn' && NOT_SENT.includes(from));
}
