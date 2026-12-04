import type { Profile, SectionData, TailoredResume, TailorLlmOutput } from '@autoapply/shared';

type Sections = { [K in 'personal' | 'summary' | 'skills' | 'experience' | 'education' | 'certifications' | 'projects' | 'links']?: SectionData<K> };

export const sectionsOf = (p: Profile) => Object.fromEntries(Object.entries(p).map(([k, v]) => [k, v!.data])) as Sections;

/** What the LLM sees: no PII (personal, links), items carry their index. */
export function tailorInput(s: Sections) {
  return {
    summary: s.summary ?? null,
    skills: s.skills ?? { technical: [], soft: [] },
    experience: (s.experience?.items ?? []).map((e, index) => ({ index, ...e })),
    projects: (s.projects?.items ?? []).map((p, index) => ({ index, ...p })),
    education: s.education?.items ?? [],
    certifications: s.certifications?.items ?? [],
  };
}

const norm = (x: string) => x.trim().toLowerCase();
const esc = (x: string) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const mentions = (text: string, term: string) => new RegExp(`(?<![a-z0-9])${esc(term)}(?![a-z0-9])`).test(text);
const numbers = (text: string) => text.match(/\d+(?:[.,]\d+)*/g) ?? [];

/**
 * Hard fabrication check (Invariant 3, ADR 0006). Empty list = OK.
 * jobTerms: job skills + match missingSkills — what a model is most tempted to inject.
 */
export function validateTailored(out: TailorLlmOutput, s: Sections, jobTerms: string[]): string[] {
  const v: string[] = [];
  const exp = s.experience?.items ?? [];
  const projects = s.projects?.items ?? [];
  const profileText = norm(JSON.stringify(tailorInput(s)));
  const known = new Set([...(s.skills?.technical ?? []), ...(s.skills?.soft ?? [])].map(norm));

  for (const sk of out.skillGroups.flatMap((g) => g.skills)) if (!known.has(norm(sk))) v.push(`Skill not in profile: "${sk}"`);

  const seen = new Set<number>();
  for (const e of out.experience) {
    if (!exp[e.index]) v.push(`Experience index ${e.index} does not exist`);
    else if (seen.has(e.index)) v.push(`Experience index ${e.index} used twice`);
    seen.add(e.index);
  }
  // dropping a job reads as an employment gap: every item stays, only its highlights are tailored
  exp.forEach((_, i) => !seen.has(i) && v.push(`Experience index ${i} omitted — every job must be kept`));
  for (const i of out.projects) if (!projects[i]) v.push(`Project index ${i} does not exist`);
  if (new Set(out.projects).size !== out.projects.length) v.push('Project listed twice');

  const written = norm([out.title, out.summary, ...out.experience.flatMap((e) => e.highlights)].join('\n'));
  const profileNums = new Set(numbers(profileText));
  for (const n of new Set(numbers(written))) if (!profileNums.has(n)) v.push(`Number not in profile: "${n}"`);
  for (const t of new Set(jobTerms.map(norm).filter((t) => t.length > 1))) {
    if (mentions(written, t) && !mentions(profileText, t)) v.push(`Mentions "${t}", which is not in the profile`);
  }
  return v;
}

/** Facts copied from the profile; only title/summary/highlights/order come from the LLM. Call after validateTailored. */
export function assembleResume(out: TailorLlmOutput, s: Sections): TailoredResume {
  const p = s.personal;
  const l = s.links;
  const exp = s.experience?.items ?? [];
  return {
    name: p?.fullName ?? '',
    contact: [[p?.city, p?.country].filter(Boolean).join(', '), p?.phone, p?.email, l?.linkedin, l?.github, l?.portfolio, l?.website].filter((x): x is string => !!x),
    title: out.title,
    summary: out.summary,
    skills: out.skillGroups.flatMap((g) => g.skills),
    skillGroups: out.skillGroups.filter((g) => g.skills.length).map((g) => ({ category: g.category.trim() || 'Skills', skills: g.skills })),
    // profile order (as on the master resume), whatever order the LLM used
    experience: [...out.experience].sort((a, b) => a.index - b.index).map(({ index, highlights }) => {
      const { current: _c, highlights: _h, ...facts } = exp[index];
      return { ...facts, highlights };
    }),
    projects: out.projects.map((i) => s.projects!.items[i]),
    education: s.education?.items ?? [],
    certifications: s.certifications?.items ?? [],
  };
}
