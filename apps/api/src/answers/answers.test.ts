import assert from 'node:assert/strict';
import { it } from 'node:test';
import { savedAnswerInputSchema } from '@autoapply/shared';

const base = { question: 'Q?', verified: false, sensitive: false };

it('forces sensitive on sensitive question types', () => {
  const r = savedAnswerInputSchema.parse({ ...base, questionKey: 'visa_sponsorship', answer: { type: 'boolean', value: false } });
  assert.equal(r.sensitive, true);
});

it('keeps sensitive=false for ordinary types', () => {
  const r = savedAnswerInputSchema.parse({ ...base, questionKey: 'notice_period', answer: { type: 'text', value: '30 days' } });
  assert.equal(r.sensitive, false);
});

it('rejects select value outside options and wrong value types', () => {
  assert.equal(
    savedAnswerInputSchema.safeParse({ ...base, questionKey: 'other', answer: { type: 'select', value: 'c', options: ['a', 'b'] } }).success,
    false,
  );
  assert.equal(savedAnswerInputSchema.safeParse({ ...base, questionKey: 'other', answer: { type: 'number', value: '5' } }).success, false);
  assert.equal(savedAnswerInputSchema.safeParse({ ...base, questionKey: 'other', answer: { type: 'date', value: '2026-13-01' } }).success, false);
});
