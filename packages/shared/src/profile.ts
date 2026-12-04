import { z } from 'zod';

// All fields required (empty string / empty array / null when unknown): OpenAI strict
// structured output rejects optional properties, and these schemas double as the LLM schema.
const str = z.string().max(5000);
const list = z.array(z.string().max(500)).max(200);
const items = <T extends z.ZodTypeAny>(item: T) => z.object({ items: z.array(item).max(100) });

export const sectionSchemas = {
  personal: z.object({ fullName: str, email: str, phone: str, country: str, city: str, address: str }),
  summary: z.object({ title: str, yearsExperience: z.number().min(0).max(80).nullable(), summary: str }),
  skills: z.object({ technical: list, soft: list }),
  experience: items(
    z.object({
      company: str,
      title: str,
      location: str,
      // kept exactly as written on the resume; never normalized (PRD §5.3: never modify dates)
      startDate: str,
      endDate: str,
      current: z.boolean(),
      highlights: list,
    }),
  ),
  education: items(z.object({ institution: str, degree: str, field: str, startDate: str, endDate: str })),
  certifications: items(z.object({ name: str, issuer: str, date: str })),
  projects: items(z.object({ name: str, description: str, url: str, technologies: list })),
  achievements: items(str),
  links: z.object({ linkedin: str, github: str, portfolio: str, website: str }),
  preferences: z.object({
    titles: list,
    countries: list,
    workModes: z.array(z.enum(['remote', 'hybrid', 'onsite'])),
    employmentTypes: z.array(z.enum(['full_time', 'part_time', 'contract', 'freelance'])),
    expectedSalary: str,
    industries: list,
    seniority: list,
  }),
};

export type SectionKey = keyof typeof sectionSchemas;
export type SectionData<K extends SectionKey> = z.infer<(typeof sectionSchemas)[K]>;
export const SECTION_KEYS = Object.keys(sectionSchemas) as SectionKey[];

export function isSectionKey(v: string): v is SectionKey {
  return Object.hasOwn(sectionSchemas, v);
}

/** What the LLM extracts from a resume: every section except preferences (not on resumes). */
const { preferences: _p, ...resumeSections } = sectionSchemas;
export const resumeExtractionSchema = z.object(resumeSections);
export type ResumeExtraction = z.infer<typeof resumeExtractionSchema>;

export type ProfileSection = { data: unknown; verified: boolean; source: 'manual' | 'resume'; updatedAt: string };
export type Profile = Partial<Record<SectionKey, ProfileSection>>;

export const sectionUpdateSchema = z.object({ data: z.unknown(), verified: z.boolean() });
