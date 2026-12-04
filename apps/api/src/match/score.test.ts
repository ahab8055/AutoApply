import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MATCH_CRITERIA, type MatchAnalysis } from '@autoapply/shared';
import { classify, pickProfile, weightedScore } from './score';

const all = (score: number) =>
  Object.fromEntries(Object.keys(MATCH_CRITERIA).map((k) => [k, { score, reason: '' }])) as MatchAnalysis['criteria'];

test('weights sum to 100', () => {
  assert.equal(Object.values(MATCH_CRITERIA).reduce((s, c) => s + c.weight, 0), 100);
});

test('weighted total', () => {
  assert.equal(weightedScore(all(80)), 80);
  // skills 100 (30%) + rest 0 → 30
  assert.equal(weightedScore({ ...all(0), skills: { score: 100, reason: '' } }), 30);
  assert.equal(weightedScore({ ...all(50), experience: { score: 90, reason: '' } }), 60);
});

test('out-of-range and NaN scores are clamped', () => {
  assert.equal(weightedScore(all(150)), 100);
  assert.equal(weightedScore(all(-20)), 0);
  assert.equal(weightedScore(all(Number.NaN)), 0);
});

test('classification boundaries', () => {
  assert.equal(classify(100), 'strong');
  assert.equal(classify(85), 'strong');
  assert.equal(classify(84), 'good');
  assert.equal(classify(70), 'good');
  assert.equal(classify(69), 'low');
  assert.equal(classify(0), 'low');
});

test('pickProfile drops PII sections and rejects empty profiles', () => {
  const sec = (data: unknown) => ({ data, verified: true, source: 'manual' as const, updatedAt: '' });
  const p = pickProfile({
    personal: sec({ email: 'x@y.z' }),
    links: sec({ linkedin: 'u' }),
    skills: sec({ technical: ['TypeScript'], soft: [] }),
  });
  assert.deepEqual(Object.keys(p ?? {}), ['skills']);
  assert.equal(pickProfile({ personal: sec({}), skills: sec({ technical: [], soft: [] }) }), null);
  assert.equal(pickProfile({}), null);
});
