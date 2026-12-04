import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { TailoredResume } from '@autoapply/shared';
import { extractText, getDocumentProxy } from 'unpdf';
import { renderPdf } from './render-pdf';

const resume: TailoredResume = {
  name: 'Ada Lovelace',
  contact: ['ada@example.com', 'Lahore, Pakistan'],
  title: 'Senior Engineer',
  summary: 'Builds analytical engines. '.repeat(20),
  skills: ['TypeScript', 'Postgres'],
  skillGroups: [{ category: 'Languages', skills: ['TypeScript', 'Postgres'] }],
  experience: Array.from({ length: 12 }, (_, i) => ({
    title: `Engineer ${i}`, company: 'Analytical Engines Ltd', location: 'London', startDate: 'Mar 2020', endDate: 'Jun 2024',
    highlights: ['Designed the “difference” engine — cut costs 30% for e\u2011commerce', 'Wrote the first program for Bernoulli numbers with very long text that has to wrap onto another line'],
  })),
  projects: [{ name: 'Notes', description: 'Annotated Menabrea', url: '', technologies: [] }] as TailoredResume['projects'],
  education: [],
  certifications: [],
};

test('PDF: valid, text extractable (ATS), wraps and paginates, WinAnsi punctuation kept', async () => {
  const buf = renderPdf(resume);
  assert.equal(buf.subarray(0, 8).toString(), '%PDF-1.4');
  const pdf = await getDocumentProxy(new Uint8Array(buf));
  assert.ok(pdf.numPages >= 2);
  const { text } = await extractText(pdf, { mergePages: true });
  for (const s of ['ADA LOVELACE', 'PROFESSIONAL EXPERIENCE', 'Engineer 11', 'Analytical Engines Ltd', 'Mar 2020', '“difference” engine', 'e-commerce', 'Bernoulli', 'Languages:', 'TypeScript, Postgres']) assert.ok(text.includes(s), s);
});
