import assert from 'node:assert/strict';
import { test } from 'node:test';
import { retryAfterMs } from './rate-limit';

test('retry-after header wins', () => {
  assert.equal(retryAfterMs({ 'retry-after': '7' }, 'try again in 23m'), 7000);
});

test('parses Groq message durations', () => {
  assert.equal(retryAfterMs({}, 'Please try again in 23m6.5s. Need more'), (23 * 60 + 6.5) * 1000);
  assert.equal(retryAfterMs(undefined, 'Please try again in 1h2m'), 62 * 60 * 1000);
  assert.equal(retryAfterMs(undefined, 'Please try again in 850ms'), 850);
  assert.equal(retryAfterMs(undefined, 'Please try again in 2.5s.'), 2500);
});

test('defaults to 60 s', () => {
  assert.equal(retryAfterMs({ 'retry-after': 'x' }, 'rate limited'), 60_000);
});
