import type { SectionKey } from '@autoapply/shared';

export type Field =
  | { key: string; label: string; kind: 'text' | 'textarea' | 'number' | 'list' | 'checkbox' }
  | { key: string; label: string; kind: 'multi'; options: Array<[string, string]> };

/** `itemFields` set = section shape is { items: [...] }. Shapes mirror packages/shared/src/profile.ts. */
export type SectionSpec = { key: SectionKey; title: string; fields?: Field[]; itemFields?: Field[]; itemLabel?: string };

const t = (key: string, label: string): Field => ({ key, label, kind: 'text' });

export const SECTIONS: SectionSpec[] = [
  { key: 'personal', title: 'Personal information', fields: [t('fullName', 'Full name'), t('email', 'Email'), t('phone', 'Phone'), t('country', 'Country'), t('city', 'City'), t('address', 'Address')] },
  { key: 'summary', title: 'Professional summary', fields: [t('title', 'Professional title'), { key: 'yearsExperience', label: 'Years of experience', kind: 'number' }, { key: 'summary', label: 'Summary', kind: 'textarea' }] },
  { key: 'skills', title: 'Skills', fields: [{ key: 'technical', label: 'Technical skills (one per line)', kind: 'list' }, { key: 'soft', label: 'Soft skills (one per line)', kind: 'list' }] },
  {
    key: 'experience', title: 'Employment history', itemLabel: 'position',
    itemFields: [t('company', 'Company'), t('title', 'Title'), t('location', 'Location'), t('startDate', 'Start date'), t('endDate', 'End date'), { key: 'current', label: 'Current role', kind: 'checkbox' }, { key: 'highlights', label: 'Highlights (one per line)', kind: 'list' }],
  },
  { key: 'education', title: 'Education', itemLabel: 'education', itemFields: [t('institution', 'Institution'), t('degree', 'Degree'), t('field', 'Field of study'), t('startDate', 'Start date'), t('endDate', 'End date')] },
  { key: 'certifications', title: 'Certifications', itemLabel: 'certification', itemFields: [t('name', 'Name'), t('issuer', 'Issuer'), t('date', 'Date')] },
  { key: 'projects', title: 'Projects', itemLabel: 'project', itemFields: [t('name', 'Name'), { key: 'description', label: 'Description', kind: 'textarea' }, t('url', 'URL'), { key: 'technologies', label: 'Technologies (one per line)', kind: 'list' }] },
  { key: 'achievements', title: 'Achievements', fields: [{ key: 'items', label: 'Achievements (one per line)', kind: 'list' }] },
  { key: 'links', title: 'Professional links', fields: [t('linkedin', 'LinkedIn'), t('github', 'GitHub'), t('portfolio', 'Portfolio'), t('website', 'Personal website')] },
  {
    key: 'preferences', title: 'Employment preferences',
    fields: [
      { key: 'titles', label: 'Preferred job titles (one per line)', kind: 'list' },
      { key: 'countries', label: 'Preferred countries (one per line)', kind: 'list' },
      { key: 'workModes', label: 'Work mode', kind: 'multi', options: [['remote', 'Remote'], ['hybrid', 'Hybrid'], ['onsite', 'Onsite']] },
      { key: 'employmentTypes', label: 'Employment type', kind: 'multi', options: [['full_time', 'Full-time'], ['part_time', 'Part-time'], ['contract', 'Contract'], ['freelance', 'Freelance']] },
      t('expectedSalary', 'Expected salary'),
      { key: 'industries', label: 'Preferred industries (one per line)', kind: 'list' },
      { key: 'seniority', label: 'Seniority levels (one per line)', kind: 'list' },
    ],
  },
];

type Obj = Record<string, unknown>;

export function emptyOf(fields: Field[]): Obj {
  const empty = { text: '', textarea: '', number: null, list: [], checkbox: false, multi: [] } as const;
  return Object.fromEntries(fields.map((f) => [f.key, structuredClone(empty[f.kind])]));
}

export function emptySection(s: SectionSpec): Obj {
  return s.itemFields ? { items: [] } : emptyOf(s.fields!);
}

/** Drops blank lines from list fields before save. */
export function clean(fields: Field[], o: Obj): Obj {
  return Object.fromEntries(fields.map((f) => [f.key, f.kind === 'list' ? (o[f.key] as string[]).map((s) => s.trim()).filter(Boolean) : o[f.key]]));
}
