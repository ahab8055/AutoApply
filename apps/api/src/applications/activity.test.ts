import assert from 'node:assert/strict';
import { test } from 'node:test';
import { nextTick } from './activity.controller';

test('next cron tick for */N minutes', () => {
  const at = (iso: string) => new Date(iso);
  assert.equal(nextTick(5, at('2026-11-26T10:03:20Z')), '2026-11-26T10:05:00.000Z');
  assert.equal(nextTick(5, at('2026-11-26T10:05:00Z')), '2026-11-26T10:10:00.000Z');
  assert.equal(nextTick(10, at('2026-11-26T10:57:59Z')), '2026-11-26T11:00:00.000Z');
});
