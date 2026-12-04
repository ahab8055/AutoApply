import { z } from 'zod';
import type { SectionData } from './profile';

// LLM selects by index and rephrases; facts (employers, titles, dates, education) are copied by code (ADR 0006).
// All fields required: doubles as the LLM schema (see profile.ts).
export const tailorLlmSchema = z.object({
  /** headline, e.g. "Senior Backend Engineer"; must not claim a level the profile lacks */
  title: z.string().max(200),
  summary: z.string().max(2000),
  /** subset of profile skills grouped by category (e.g. "Languages"), most relevant group/skill first */
  skillGroups: z.array(z.object({ category: z.string().max(60), skills: z.array(z.string().max(200)).max(40) })).max(10),
  /** index into profile experience.items; highlights rephrased from that entry's own highlights */
  experience: z.array(z.object({ index: z.number().int(), highlights: z.array(z.string().max(600)).max(12) })).max(30),
  /** indices into profile projects.items */
  projects: z.array(z.number().int()).max(20),
});
export type TailorLlmOutput = z.infer<typeof tailorLlmSchema>;

export type TailorStatus = 'pending' | 'done' | 'failed';

export type TailoredResume = {
  name: string;
  contact: string[];
  title: string;
  summary: string;
  skills: string[];
  /** same skills grouped as on the master resume; absent on resumes tailored before 2026-11-25 */
  skillGroups?: { category: string; skills: string[] }[];
  experience: (Omit<SectionData<'experience'>['items'][number], 'highlights' | 'current'> & { highlights: string[] })[];
  projects: SectionData<'projects'>['items'];
  education: SectionData<'education'>['items'];
  certifications: SectionData<'certifications'>['items'];
};

export type TailoredRecord = {
  jobId: string;
  status: TailorStatus;
  content: TailoredResume | null;
  violations: string[] | null;
  error: string | null;
  model: string | null;
  updatedAt: string;
};
