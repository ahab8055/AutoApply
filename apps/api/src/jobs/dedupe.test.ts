import assert from 'node:assert/strict';
import { test } from 'node:test';
import { dedupeKey } from './dedupe';

test('company suffixes, case and punctuation do not matter', () => {
  const k = dedupeKey('Acme, Inc.', 'Senior Engineer - Backend', 'Berlin, Germany');
  assert.equal(dedupeKey('ACME', 'senior engineer, backend', 'berlin germany'), k);
  assert.equal(dedupeKey('Acme LLC', 'Senior  Engineer / Backend', ' Berlin,Germany '), k);
});

test('different location or title differs; suffix words kept in titles', () => {
  const k = dedupeKey('Acme', 'Engineer', 'Berlin');
  assert.notEqual(dedupeKey('Acme', 'Engineer', 'London'), k);
  assert.notEqual(dedupeKey('Acme', 'Co-founder', 'Berlin'), dedupeKey('Acme', 'founder', 'Berlin'));
});
