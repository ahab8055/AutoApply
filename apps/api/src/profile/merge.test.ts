import assert from 'node:assert/strict';
import { it } from 'node:test';
import type { ResumeExtraction } from '@autoapply/shared';
import { sectionsToApply } from './merge';

const extracted = {
  personal: { fullName: 'A', email: '', phone: '', country: '', city: '', address: '' },
  summary: { title: 'Dev', yearsExperience: 3, summary: '' },
  skills: { technical: ['ts'], soft: [] },
  experience: { items: [] },
  education: { items: [] },
  certifications: { items: [] },
  projects: { items: [] },
  achievements: { items: [] },
  links: { linkedin: '', github: '', portfolio: '', website: '' },
} satisfies ResumeExtraction;

it('never overwrites verified sections and never touches preferences', () => {
  const keys = sectionsToApply(extracted, new Set(['skills', 'personal'])).map(([k]) => k);
  assert.ok(!keys.includes('skills'));
  assert.ok(!keys.includes('personal'));
  assert.ok(!keys.includes('preferences'));
  assert.ok(keys.includes('summary'));
  assert.equal(keys.length, 7);
});
