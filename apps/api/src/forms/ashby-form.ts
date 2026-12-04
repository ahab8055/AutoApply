import type { DetectedField, FormFieldGroup, FormFieldType } from '@autoapply/shared';

/**
 * Ashby application form (ADR 0011). Source: the GraphQL endpoint the hosted job page itself calls
 * (`jobs.ashbyhq.com/api/non-user-graphql`, read-only, no auth). Undocumented → anything unexpected fails closed.
 */
type AshbyField = { path: string; title: string; type: string; isDeactivated?: boolean; selectableValues?: { label: string; value: string }[] | null };
type AshbyForm = { sections: { fieldEntries: { field?: AshbyField; isRequired?: boolean }[] }[] };
export type AshbyPosting = { data?: { jobPosting?: { applicationForm?: AshbyForm | null; surveyForms?: AshbyForm[] | null } | null } };

/** Ashby system paths → our standard names (map-fields keys). Extension reverses this (apps/extension/fill.js). */
export const ASHBY_SYSTEM: Record<string, string> = {
  _systemfield_name: 'full_name',
  _systemfield_email: 'email',
  _systemfield_resume: 'resume',
  _systemfield_location: 'location',
};

const TYPES: Record<string, FormFieldType> = {
  String: 'text',
  Email: 'text',
  Phone: 'text',
  Url: 'text',
  Number: 'text',
  Location: 'text',
  Date: 'text', // "Pick date..." text input; typed dates in any common format are accepted (checked live 2026-12-01)
  LongText: 'textarea',
  Boolean: 'select',
  ValueSelect: 'select',
  MultiValueSelect: 'multiselect',
  File: 'file',
};
const YES_NO = [
  { label: 'Yes', value: 'yes' },
  { label: 'No', value: 'no' },
];

function fields(form: AshbyForm | null | undefined, group: FormFieldGroup): DetectedField[] {
  return (form?.sections ?? []).flatMap((s) =>
    s.fieldEntries.flatMap(({ field: f, isRequired }) => {
      if (!f?.path || f.isDeactivated) return [];
      const name = ASHBY_SYSTEM[f.path] ?? f.path;
      const type = TYPES[f.type] ?? 'unknown';
      return [{
        name,
        label: f.title.trim(),
        type,
        required: !!isRequired,
        options: f.type === 'Boolean' ? YES_NO : (f.selectableValues ?? []).map((v) => ({ label: v.label.trim(), value: String(v.value) })),
        group: group === 'question' && name in STANDARD ? 'standard' : group,
      } satisfies DetectedField];
    }),
  );
}
const STANDARD = { full_name: 1, email: 1, resume: 1 };

export function parseAshbyForm(json: AshbyPosting): DetectedField[] {
  const jp = json.data?.jobPosting;
  if (!jp?.applicationForm) throw new Error('Ashby returned no application form');
  return [...fields(jp.applicationForm, 'question'), ...(jp.surveyForms ?? []).flatMap((f) => fields(f, 'demographic'))];
}

const QUERY = `query ApiJobPosting($organizationHostedJobsPageName: String!, $jobPostingId: String!) {
  jobPosting(organizationHostedJobsPageName: $organizationHostedJobsPageName, jobPostingId: $jobPostingId) {
    applicationForm { sections { fieldEntries { ... on FormFieldEntry { field isRequired } } } }
    surveyForms { sections { fieldEntries { ... on FormFieldEntry { field isRequired } } } }
  }
}`;

export async function fetchAshbyForm(org: string, id: string) {
  const res = await fetch('https://jobs.ashbyhq.com/api/non-user-graphql?op=ApiJobPosting', {
    method: 'POST',
    signal: AbortSignal.timeout(90_000),
    headers: { 'content-type': 'application/json', accept: 'application/json' },
    body: JSON.stringify({ operationName: 'ApiJobPosting', variables: { organizationHostedJobsPageName: org, jobPostingId: id }, query: QUERY }),
  });
  if (!res.ok) throw new Error(`jobs.ashbyhq.com returned ${res.status}`);
  return parseAshbyForm((await res.json()) as AshbyPosting);
}
