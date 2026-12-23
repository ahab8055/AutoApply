import assert from 'node:assert/strict';
import { test } from 'node:test';
import { recentText, timelineText } from '../app/status.ts';

const prefix = 'Engineer: needs_user: UI @ 🌱 @ Labs: ready: ';

test('Timeline and Recent label stored status messages and preserve the surrounding text', () => {
  for (const [detail, expected] of [
    ['needs_user: File: ready → submitted', 'Stopped: needs you: File: ready → submitted'],
    ['uncertain: Timeout', 'Unconfirmed: Timeout'],
    ['submitted: OK', 'Submitted: OK'],
    ['needs_review → ready', 'Answer questions → Ready to submit'],
    ['submitted → interview (by you)', 'Submitted → Interview (by you)'],
    ['new → submitted (you applied yourself)', 'New → Submitted (you applied yourself)'],
    ['ready → submitted (you applied yourself)', 'Ready to submit → Submitted (you applied yourself)'],
    ['future_state: OK', 'future_state: OK'],
    ['ready → unknown', 'ready → unknown'],
    ['constructor: x', 'constructor: x'],
    ['Stopped: needs you: File', 'Stopped: needs you: File'],
  ]) {
    assert.equal(timelineText({ kind: 'status', detail }), expected);
    assert.equal(recentText({ text: prefix + detail, statusDetailStart: prefix.length }), prefix + expected);
  }
});

test('leave other events, pipeline messages and unmarked rows alone', () => {
  for (const kind of ['prepared', 'note', 'resolved', 'submit_started']) {
    const detail = 'needs_user: literal';
    assert.equal(timelineText({ kind, detail }), detail);
  }
  for (const text of [prefix + 'needs_user: literal', 'Skipped for 24 h: UI @ Labs — uncertain: error']) {
    assert.equal(recentText({ text }), text);
  }
});
