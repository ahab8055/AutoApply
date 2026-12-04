import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { TailorLlmOutput } from '@autoapply/shared';
import { assembleResume, validateTailored } from './tailor';

const s = {
  personal: { fullName: 'Ada L', email: 'a@x.test', phone: '', country: 'UK', city: 'London', address: '' },
  skills: { technical: ['TypeScript', 'PostgreSQL'], soft: ['Mentoring'] },
  experience: { items: [{ company: 'Acme', title: 'Engineer', location: 'Remote', startDate: 'Jan 2020', endDate: 'Present', current: true, highlights: ['Cut API latency by 40%'] }] },
  projects: { items: [{ name: 'P', description: 'd', url: '', technologies: [] }] },
};
const ok: TailorLlmOutput = { title: 'Software Engineer', summary: 'TypeScript engineer.', skillGroups: [{ category: 'Languages', skills: ['typescript'] }, { category: 'Soft', skills: ['Mentoring'] }], experience: [{ index: 0, highlights: ['Reduced API latency 40%'] }], projects: [0] };

test('clean output passes and copies facts', () => {
  assert.deepEqual(validateTailored(ok, s, ['TypeScript', 'Kubernetes']), []);
  const r = assembleResume(ok, s);
  assert.equal(r.experience[0].company, 'Acme');
  assert.equal(r.experience[0].startDate, 'Jan 2020');
  assert.deepEqual(r.contact, ['London, UK', 'a@x.test']);
  assert.deepEqual(r.skillGroups, [{ category: 'Languages', skills: ['typescript'] }, { category: 'Soft', skills: ['Mentoring'] }]);
});

test('invented skill, number, index and injected job term fail', () => {
  const bad: TailorLlmOutput = { ...ok, skillGroups: [{ category: 'Languages', skills: ['Go'] }], summary: 'Kubernetes expert with 10 years.', experience: [{ index: 3, highlights: [] }], projects: [0, 0] };
  const v = validateTailored(bad, s, ['Kubernetes']);
  assert.ok(v.some((x) => x.includes('Skill not in profile: "Go"')));
  assert.ok(v.some((x) => x.includes('Number not in profile: "10"')));
  assert.ok(v.some((x) => x.includes('index 3')));
  assert.ok(v.some((x) => x.includes('"kubernetes"')));
  assert.ok(v.some((x) => x.includes('Project listed twice')));
});

test('omitted job fails', () => {
  assert.ok(validateTailored({ ...ok, experience: [] }, s, []).some((x) => x.includes('index 0 omitted')));
});

test('term inside a longer word is not a mention', () => {
  assert.deepEqual(validateTailored({ ...ok, summary: 'TypeScript engineer, Gopher fan.' }, s, ['Go']).filter((x) => x.includes('"go"')), []);
});
