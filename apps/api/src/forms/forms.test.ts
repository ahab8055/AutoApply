import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import type { DetectedField, Profile } from '@autoapply/shared';
import { parseAshbyForm, type AshbyPosting } from './ashby-form';
import { parseGreenhouseForm, type GhForm } from './greenhouse-form';
import { acceptMatches } from '../llm/match-questions';
import { detectForm, mapField, unanswered, type MapAnswer, type MapContext } from './map-fields';

const dir = join(__dirname, 'fixtures');
const fixtures = readdirSync(dir)
  .filter((f) => f.startsWith('gh-'))
  .map((f) => [f, parseGreenhouseForm(JSON.parse(readFileSync(join(dir, f), 'utf8')) as GhForm)] as const);

const at = (iso: string) => ({ verified: true, source: 'manual' as const, updatedAt: iso });
const profile: Profile = {
  personal: { data: { fullName: 'Ada Lovelace', email: 'ada@x.test', phone: '+44 1', country: 'UK', city: 'London', address: '' }, ...at('') },
  links: { data: { linkedin: 'https://linkedin.com/in/ada', github: '', portfolio: '', website: '' }, ...at('') },
};
const answer = (o: Partial<MapAnswer>): MapAnswer => ({
  id: 'a1',
  questionKey: 'other',
  question: 'Q',
  answer: { type: 'text', value: 'x' },
  verified: true,
  sensitive: false,
  aliases: [],
  ...o,
});
const ctx = (answers: MapAnswer[] = []): MapContext => ({ profile, answers, resume: 'master_resume' });
const field = (o: Partial<DetectedField>): DetectedField => ({ name: 'question_1', label: 'Q', type: 'text', required: true, options: [], group: 'question', ...o });
const yesNo = [
  { label: 'Yes', value: '1' },
  { label: 'No', value: '0' },
];

test('5 real Greenhouse forms parse into known field types', () => {
  assert.equal(fixtures.length, 5);
  for (const [name, fields] of fixtures) {
    assert.ok(fields.length >= 10, name);
    for (const f of fields) {
      assert.notEqual(f.type, 'unknown', `${name} ${f.name}`);
      assert.ok(f.label && f.name, `${name} ${f.name}`);
      if (f.type === 'select' || f.type === 'multiselect') assert.ok(f.options.length, `${name} ${f.label}`);
    }
    for (const n of ['first_name', 'last_name', 'email', 'resume']) assert.equal(fields.find((f) => f.name === n)?.group, 'standard', `${name} ${n}`);
    assert.ok(!fields.some((f) => f.name === 'resume_text'), 'paste-text alternative dropped');
    assert.ok(!fields.some((f) => f.name === 'cover_letter'), 'cover letter → paste-text box, not file');
  }
  const all = fixtures.flatMap(([, f]) => f);
  assert.ok(all.some((f) => f.group === 'compliance'));
  assert.ok(all.some((f) => f.group === 'demographic' && f.options.length));
  assert.ok(all.some((f) => f.group === 'location' && f.type === 'hidden'));
});

test('every fixture field gets a state; sensitive and hidden never fillable', () => {
  for (const [name, fields] of fixtures) {
    const d = detectForm('j', fields, ctx());
    assert.equal(Object.values(d.counts).reduce((a, b) => a + b, 0), fields.length, name);
    for (const f of d.fields) if (f.group === 'compliance' || f.group === 'demographic' || f.type === 'hidden') assert.notEqual(f.state, 'fillable', `${name} ${f.label}`);
    assert.equal(d.fields.find((f) => f.name === 'email')?.value, 'ada@x.test');
    assert.equal(d.fields.find((f) => f.name === 'last_name')?.value, 'Lovelace');
  }
});

test('exact-text verified answer fills; reworded question only suggests', () => {
  const saved = answer({ questionKey: 'notice_period', question: 'What is your notice period?', answer: { type: 'text', value: '4 weeks' } });
  const exact = mapField(field({ label: 'What is your notice  period' }), ctx([saved]));
  assert.equal(exact.state, 'fillable');
  assert.equal(exact.value, '4 weeks');
  const reworded = mapField(field({ label: 'What notice period does your current employer require?' }), ctx([saved]));
  assert.equal(reworded.state, 'review');
});

test('unverified answer, option mismatch → review; boolean maps to Yes/No option', () => {
  const q = 'Have you worked here before?';
  assert.equal(mapField(field({ label: q }), ctx([answer({ question: q, verified: false })])).state, 'review');
  const sel = field({ label: q, type: 'select', options: yesNo });
  assert.equal(mapField(sel, ctx([answer({ question: q })])).state, 'review');
  const b = mapField(sel, ctx([answer({ question: q, answer: { type: 'boolean', value: false } })]));
  assert.deepEqual([b.state, b.value], ['fillable', '0']);
});

test('sensitive (ADR 0015): confirmed once → fills; unconfirmed → review; optional unanswered left blank', () => {
  const q = 'Will you require visa sponsorship?';
  const sel = field({ label: q, type: 'select', options: yesNo });
  const saved = answer({ questionKey: 'visa_sponsorship', question: q, sensitive: true, answer: { type: 'boolean', value: false } });
  assert.deepEqual([mapField(sel, ctx([saved])).state, mapField(sel, ctx([saved])).value], ['fillable', '0']);
  assert.equal(mapField(sel, ctx([{ ...saved, verified: false }])).state, 'review');
  assert.equal(mapField(sel, ctx()).state, 'review');
  assert.equal(mapField(field({ label: 'Gender', group: 'demographic', required: false, type: 'select', options: yesNo }), ctx()).state, 'missing');
  const gender = answer({ questionKey: 'demographic', question: 'Gender', sensitive: true, answer: { type: 'text', value: 'Yes' } });
  assert.equal(mapField(field({ label: 'Gender', group: 'demographic', required: false, type: 'select', options: yesNo }), ctx([gender])).state, 'fillable');
});

test('alias wording reuses the saved answer', () => {
  const saved = answer({ questionKey: 'notice_period', question: 'What is your notice period?', answer: { type: 'text', value: '4 weeks' }, aliases: ['How soon could you start?'] });
  const m = mapField(field({ label: 'How soon could you start' }), ctx([saved]));
  assert.deepEqual([m.state, m.value], ['fillable', '4 weeks']);
  assert.match(m.reason, /same meaning/);
});

test('required unresolved fields count as blocking', () => {
  const d = detectForm('j', [field({ name: 'email', group: 'standard' }), field({ label: 'Why us?' }), field({ label: 'Optional', required: false })], ctx());
  assert.deepEqual([d.counts.fillable, d.counts.missing, d.blocking], [1, 2, 1]);
});

// Ashby (ADR 0011): 5 live forms saved 2026-11-25
const ashbyFixtures = readdirSync(dir)
  .filter((f) => f.startsWith('ashby-'))
  .map((f) => [f, parseAshbyForm(JSON.parse(readFileSync(join(dir, f), 'utf8')) as AshbyPosting)] as const);

test('5 real Ashby forms parse; system fields get standard names', () => {
  assert.equal(ashbyFixtures.length, 5);
  for (const [name, fields] of ashbyFixtures) {
    for (const f of fields) assert.notEqual(f.type, 'unknown', `${name} ${f.name}`);
    const names = fields.map((f) => f.name);
    assert.ok(names.includes('full_name') && names.includes('email') && names.includes('resume'), name);
  }
});

test('Ashby: booleans become Yes/No selects, EEOC survey is demographic, mapping fills name/email/resume', () => {
  const ch = ashbyFixtures.find(([n]) => n === 'ashby-clickhouse.json')![1];
  const bool = ch.find((f) => f.options.length === 2 && f.options[0].value === 'yes')!;
  assert.equal(bool.type, 'select');
  assert.deepEqual(ch.filter((f) => f.group === 'demographic').map((f) => f.name), ['_systemfield_eeoc_gender', '_systemfield_eeoc_race', '_systemfield_eeoc_veteran_status']);
  const d = detectForm('j', ch, ctx());
  const by = (n: string) => d.fields.find((f) => f.name === n)!;
  assert.equal(by('full_name').value, 'Ada Lovelace');
  assert.equal(by('email').state, 'fillable');
  assert.equal(by('resume').value, 'master_resume');
  // voluntary EEOC: left blank, never auto-filled
  assert.equal(by('_systemfield_eeoc_gender').state, 'missing');
});

test('Ashby: malformed response fails closed', () => {
  assert.throws(() => parseAshbyForm({ data: { jobPosting: null } }), /no application form/);
});

test('LLM question matches: only confident, existing ids, first per label', () => {
  const labels = ['Need sponsorship?', 'Favourite colour?'];
  const m = acceptMatches(
    [
      { index: 0, savedId: 'a1', confidence: 0.95 },
      { index: 0, savedId: 'a2', confidence: 0.99 },
      { index: 1, savedId: 'a1', confidence: 0.5 },
      { index: 5, savedId: 'a1', confidence: 1 },
      { index: 1, savedId: 'nope', confidence: 1 },
    ],
    labels,
    new Set(['a1', 'a2']),
  );
  assert.deepEqual([...m], [['Need sponsorship?', 'a1']]);
});

test('unanswered = no profile value and no same-wording answer', () => {
  const saved = answer({ questionKey: 'notice_period', question: 'Notice period?' });
  const d = detectForm('j', [field({ name: 'email', group: 'standard' }), field({ label: 'Why us?' }), field({ name: 'q2', label: 'Notice period?' }), field({ name: 'q3', label: 'When can you start?' })], ctx([saved]));
  assert.deepEqual(unanswered(d.fields).map((f) => f.label), ['Why us?', 'When can you start?']);
});
