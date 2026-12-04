import assert from 'node:assert/strict';
import { test } from 'node:test';
import { savedAnswerInputSchema, type FormField } from '@autoapply/shared';
import { applicationStatus, detected, finalValues, needsReview, planReview, toSavedAnswer, validateAnswer, type PlanItem } from './review';

const f = (o: Partial<FormField>): FormField => ({
  name: 'q1',
  label: 'Why us?',
  type: 'text',
  required: true,
  options: [],
  group: 'question',
  state: 'missing',
  confidence: 0,
  value: null,
  source: null,
  reason: 'No saved answer',
  ...o,
});
const item = (field: FormField, o: Partial<PlanItem> = {}): PlanItem => ({ id: `i-${field.name}`, fieldName: field.name, field: detected(field), status: 'pending', answer: null, ...o });
const yesNo = [
  { label: 'Yes', value: '1' },
  { label: 'No', value: '0' },
];

test('review triggers', () => {
  assert.ok(needsReview(f({})));
  assert.ok(!needsReview(f({ required: false })));
  assert.ok(needsReview(f({ required: false, state: 'review' })));
  assert.ok(!needsReview(f({ state: 'fillable', value: 'x' })));
  assert.ok(!needsReview(f({ type: 'hidden', state: 'unsupported' })));
  assert.ok(needsReview(f({ type: 'unknown', state: 'unsupported' })));
});

test('re-plan keeps decisions on unchanged questions only', () => {
  const q = f({});
  const answered = item(q, { status: 'answered', answer: 'Because' });
  assert.deepEqual(planReview([q], [answered]), { create: [], removeIds: [] });
  // answer survives even when the field would now map on its own
  assert.deepEqual(planReview([f({ state: 'fillable', value: 'x' })], [answered]).removeIds, []);
  const reworded = f({ label: 'Why do you want to join?' });
  assert.deepEqual(planReview([reworded], [answered]), { create: [reworded], removeIds: ['i-q1'] });
  // pending item no longer needed → removed
  assert.deepEqual(planReview([f({ state: 'fillable', value: 'x' })], [item(q)]), { create: [], removeIds: ['i-q1'] });
});

test('answer validation', () => {
  const sel = detected(f({ type: 'select', options: yesNo }));
  assert.equal(validateAnswer(sel, '1'), null);
  assert.ok(validateAnswer(sel, 'Yes'));
  const multi = detected(f({ type: 'multiselect', options: yesNo }));
  assert.equal(validateAnswer(multi, ['1', '0']), null);
  assert.ok(validateAnswer(multi, ['1', '1']));
  assert.ok(validateAnswer(multi, '1'));
  assert.ok(validateAnswer(detected(f({ type: 'file' })), 'x'));
});

test('blocked application becomes ready once answered (exit criterion)', () => {
  const email = f({ name: 'email', state: 'fillable', value: 'a@x.test' });
  const q = f({});
  const opt = f({ name: 'q2', required: false, state: 'review', value: 'maybe' });
  const items = [item(q), item(opt)];
  assert.equal(applicationStatus([email, q, opt], items), 'needs_review');
  items[0] = { ...items[0], status: 'answered', answer: 'Because' };
  assert.equal(applicationStatus([email, q, opt], items), 'needs_review', 'optional item still pending');
  items[1] = { ...items[1], status: 'dismissed' };
  assert.equal(applicationStatus([email, q, opt], items), 'ready');
  assert.deepEqual(finalValues([email, q, opt], items), { email: 'a@x.test', q1: 'Because' });
});

test('saved answers are reusable and schema-valid', () => {
  const sel = f({ label: 'Will you require visa sponsorship?', type: 'select', options: yesNo });
  const s = savedAnswerInputSchema.parse(toSavedAnswer(sel, '0'));
  assert.deepEqual([s.questionKey, s.sensitive, s.answer], ['visa_sponsorship', true, { type: 'text', value: 'No' }]);
  assert.equal(toSavedAnswer(f({ type: 'multiselect', options: yesNo }), ['1']), null);
  assert.equal(savedAnswerInputSchema.parse(toSavedAnswer(f({ group: 'demographic', label: 'Gender' }), 'x')).sensitive, true);
});
