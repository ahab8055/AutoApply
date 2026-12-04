import assert from 'node:assert/strict';
import { test } from 'node:test';
import { jobSchema } from '@autoapply/shared';
import { greenhouse, mapGreenhouse } from './adapters/greenhouse';
import { ashby, mapAshby } from './adapters/ashby';
import { lever, mapLever } from './adapters/lever';
import { htmlToText } from './adapters/types';
import gh from './fixtures/greenhouse.json';
import lv from './fixtures/lever.json';
import ab from './fixtures/ashby.json';

test('greenhouse maps fixture to valid normalized jobs', () => {
  const [remote, office] = gh.jobs.map((j) => mapGreenhouse(j, 'gitlab'));
  assert.equal(remote.externalId, '8638232002');
  assert.equal(remote.company, 'GitLab');
  assert.equal(remote.url, 'https://job-boards.greenhouse.io/gitlab/jobs/8638232002');
  assert.equal(remote.workMode, 'remote');
  assert.equal(office.workMode, 'unknown');
  assert.match(remote.description, /^GitLab is the intelligent orchestration platform/);
  assert.doesNotMatch(remote.description, /<|&lt;|&quot;/);
  for (const j of [remote, office]) assert.ok(jobSchema.safeParse(j).success);
});

test('lever maps work mode, salary, commitment', () => {
  const [remote, onsite] = lv.map((p) => mapLever(p, 'palantir'));
  assert.equal(remote.workMode, 'remote');
  assert.equal(onsite.workMode, 'onsite');
  assert.deepEqual([remote.salaryMin, remote.salaryMax, remote.currency], [120000, 180000, 'USD']);
  assert.equal(onsite.salaryMin, null);
  assert.equal(onsite.employmentType, 'Full-time');
  assert.equal(onsite.location, 'London, United Kingdom');
  assert.match(onsite.publishedAt, /^\d{4}-\d\d-\d\dT/);
  assert.ok(onsite.url.startsWith('https://jobs.lever.co/palantir/'));
  for (const j of [remote, onsite]) assert.ok(jobSchema.safeParse(j).success);
});

test('htmlToText decodes double-encoded html and keeps list structure', () => {
  assert.equal(htmlToText('&lt;p&gt;A &amp;amp; B&lt;/p&gt;&lt;ul&gt;&lt;li&gt;one&lt;/li&gt;&lt;li&gt;two&lt;/li&gt;&lt;/ul&gt;'), 'A & B\n- one\n- two');
  assert.equal(htmlToText('<p>x&nbsp;&#39;y&#x27;</p>'), "x 'y'");
});

test('job URLs are recognized per source', () => {
  assert.deepEqual(greenhouse.matchUrl(new URL('https://job-boards.greenhouse.io/GitLab/jobs/123?gh_src=x')), { token: 'gitlab', id: '123' });
  assert.deepEqual(greenhouse.matchUrl(new URL('https://boards.greenhouse.io/airbnb/jobs/9')), { token: 'airbnb', id: '9' });
  assert.equal(greenhouse.matchUrl(new URL('https://evilgreenhouse.io/a/jobs/1')), null);
  const id = '6ed76ce8-4156-4b60-b120-403538bd66cd';
  assert.deepEqual(lever.matchUrl(new URL(`https://jobs.lever.co/palantir/${id}/apply`)), { token: 'palantir', id });
  assert.equal(lever.matchUrl(new URL('https://www.linkedin.com/jobs/view/123')), null);
});

test('ashby maps workplace type, salary, employment type', () => {
  const [remote, hybrid] = ab.jobs.map((j) => mapAshby(j, 'livekit'));
  assert.equal(remote.title, 'Software Engineer, Agents');
  assert.equal(remote.workMode, 'remote');
  assert.equal(hybrid.workMode, 'hybrid');
  assert.deepEqual([remote.salaryMin, remote.salaryMax, remote.currency], [135000, 300000, 'USD']);
  assert.equal(hybrid.salaryMin, null);
  assert.equal(remote.employmentType, 'Full-time');
  assert.equal(remote.url, 'https://jobs.ashbyhq.com/livekit/1757f49e-7e19-4c45-85f7-e4637dff66fb');
  assert.ok(remote.description.length > 50);
  for (const j of [remote, hybrid]) assert.ok(jobSchema.safeParse(j).success);
  assert.deepEqual(ashby.matchUrl(new URL('https://jobs.ashbyhq.com/LiveKit/1757f49e-7e19-4c45-85f7-e4637dff66fb/application')), {
    token: 'livekit',
    id: '1757f49e-7e19-4c45-85f7-e4637dff66fb',
  });
  assert.equal(ashby.matchUrl(new URL('https://jobs.lever.co/livekit/1757f49e-7e19-4c45-85f7-e4637dff66fb')), null);
});
