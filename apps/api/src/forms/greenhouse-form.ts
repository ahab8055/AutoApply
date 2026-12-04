import type { DetectedField, FormFieldGroup, FormFieldType } from '@autoapply/shared';
import { decode, fetchJson } from '../jobs/adapters/types';

// Job Board API `?questions=true` (ADR 0007): https://developers.greenhouse.io/job-board.html#retrieve-a-job
type GhField = { name: string; type: string; values?: { label: string; value: string | number }[] };
type GhQuestion = { label: string; required: boolean | null; fields: GhField[] };
type GhDemographic = { id: number; label: string; required: boolean | null; type: string; answer_options?: { id: number; label: string }[] };
export type GhForm = {
  questions?: GhQuestion[] | null;
  location_questions?: GhQuestion[] | null;
  compliance?: { questions: GhQuestion[] }[] | null;
  demographic_questions?: { questions: GhDemographic[] } | null;
};

const TYPES: Record<string, FormFieldType> = {
  input_text: 'text',
  textarea: 'textarea',
  input_file: 'file',
  input_hidden: 'hidden',
  multi_value_single_select: 'select',
  multi_value_multi_select: 'multiselect',
};
const STANDARD = new Set(['first_name', 'last_name', 'email', 'phone', 'resume', 'cover_letter']);

function fromQuestions(qs: GhQuestion[] | null | undefined, group: FormFieldGroup): DetectedField[] {
  return (qs ?? []).flatMap((q) => {
    // "Resume/CV" = file + paste-text alternative; we upload the resume file. No cover letter file exists → its paste-text box
    const fields = q.fields.length > 1 ? [q.fields.find((f) => f.name === 'cover_letter_text') ?? q.fields.find((f) => f.type === 'input_file') ?? q.fields[0]] : q.fields;
    return fields.map((f) => ({
      name: f.name,
      label: decode(q.label).trim(),
      type: TYPES[f.type] ?? 'unknown',
      required: !!q.required,
      options: (f.values ?? []).map((v) => ({ label: decode(v.label).trim(), value: String(v.value) })),
      group: group === 'question' && STANDARD.has(f.name) ? 'standard' : group,
    }));
  });
}

export function parseGreenhouseForm(json: GhForm): DetectedField[] {
  const demographic: DetectedField[] = (json.demographic_questions?.questions ?? []).map((q) => ({
    name: `demographic_${q.id}`,
    label: decode(q.label).trim(),
    type: TYPES[q.type] ?? 'unknown',
    required: !!q.required,
    options: (q.answer_options ?? []).map((o) => ({ label: decode(o.label).trim(), value: String(o.id) })),
    group: 'demographic',
  }));
  return [
    ...fromQuestions(json.questions, 'question'),
    ...fromQuestions(json.location_questions, 'location'),
    ...(json.compliance ?? []).flatMap((c) => fromQuestions(c.questions, 'compliance')),
    ...demographic,
  ];
}

export async function fetchGreenhouseForm(token: string, jobId: string) {
  const url = `https://boards-api.greenhouse.io/v1/boards/${encodeURIComponent(token)}/jobs/${encodeURIComponent(jobId)}?questions=true`;
  return parseGreenhouseForm(await fetchJson<GhForm>(url));
}
