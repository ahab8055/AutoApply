import assert from 'node:assert/strict';
import { test } from 'node:test';
import { extractBoardTokens } from './hn';
import { titleFilter } from './title-filter';

test('extracts board tokens from HN comment html (entity-encoded slashes, embeds, dupes)', () => {
  const html =
    'Acme | Remote<p>Apply: <a href="https:&#x2F;&#x2F;jobs.ashbyhq.com&#x2F;Acme-AI&#x2F;123" rel="nofollow">https:&#x2F;&#x2F;jobs.ashbyhq.com&#x2F;Acme-AI&#x2F;123</a>' +
    ' or https://boards.greenhouse.io/embed/job_board?for=widgetco and https://job-boards.eu.greenhouse.io/eurostuff/jobs/1' +
    ' also https://jobs.lever.co/curai/abc and javascript:alert(1) https://jobs.lever.co/bad%20token';
  const got = extractBoardTokens(html).map((s) => `${s.kind}/${s.token}`).sort();
  assert.deepEqual(got, ['ashby/acme-ai', 'greenhouse/eurostuff', 'greenhouse/widgetco', 'lever/bad', 'lever/curai']);
});

test('ignores non-board links and junk segments', () => {
  assert.deepEqual(extractBoardTokens('https://boards.greenhouse.io/embed/ https://example.com/jobs.lever.co.evil'), []);
});

test('title filter: comma-separated titles in one item are split', () => {
  const keep = titleFilter(['Software Engineer, Full Stack, AI Engineer, Frontend, Backend']);
  assert.equal(keep('Senior Backend Engineer'), true);
  assert.equal(keep('Front End Developer'), true);
  assert.equal(keep('Account Executive'), false);
});

test('title filter: no prefs keeps all', () => {
  assert.equal(titleFilter([])('Account Executive'), true);
  assert.equal(titleFilter(['  ', ''])('Anything'), true);
});

test('title filter: whole-word, case/punctuation-insensitive phrase match', () => {
  const keep = titleFilter(['Software Engineer', 'Full-Stack', 'AI', 'C++']);
  assert.equal(keep('Senior Software Engineer, Agents'), true);
  assert.equal(keep('Fullstack Developer'), true);
  assert.equal(keep('Full Stack Engineer (Remote)'), true);
  assert.equal(keep('Staff AI Researcher'), true);
  assert.equal(keep('C++ Developer'), true);
  assert.equal(keep('Account Executive'), false);
  assert.equal(keep('Maintenance Technician'), false); // "ai" inside a word doesn't count
  assert.equal(keep('Software Engineering Manager'), false);
});
