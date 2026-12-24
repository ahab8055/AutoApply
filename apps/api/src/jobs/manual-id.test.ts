import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import { manualExternalId } from './manual-id';

const id = (url: string) => manualExternalId(new URL(url));

test('jobs that differ only by a job id in the query are different jobs', () => {
  for (const [a, b] of [
    ['https://www.indeed.com/viewjob?jk=1', 'https://www.indeed.com/viewjob?jk=2'],
    ['https://www.linkedin.com/jobs/search/?currentJobId=1&keywords=node', 'https://www.linkedin.com/jobs/search/?currentJobId=2&keywords=node'],
    ['https://example.com/careers?posting=1', 'https://example.com/careers?posting=2'], // site we know nothing about
    ['https://example.com/job?ref=A1', 'https://example.com/job?ref=A2'], // job reference, not a referrer
    ['https://example.com/job?12345', 'https://example.com/job?67890'], // bare id, no value
    ['https://example.com/job?AbC', 'https://example.com/job?abc'],
  ]) assert.notEqual(id(a), id(b), a);
});

test('the same job with other tracking or search params is one job', () => {
  for (const [a, b] of [
    ['https://www.indeed.com/viewjob?jk=1', 'https://www.indeed.com/viewjob/?from=serp&tk=abc&vjs=3&jk=1&utm_source=x'],
    ['https://www.linkedin.com/jobs/search/?currentJobId=1&keywords=node', 'https://www.linkedin.com/jobs/search/?keywords=react&trk=x&currentJobId=1'],
    ['https://example.com/careers?posting=1&team=2', 'https://EXAMPLE.com/careers?team=2&UTM_Campaign=y&gclid=z&posting=1#apply'],
    ['https://example.com/jobs/1', 'https://example.com/jobs/1/?utm_source=a&utm_medium=b&source=c'],
    ['https://www.linkedin.com/jobs/view/1/', 'https://www.linkedin.com/jobs/view/1/?refId=a&trackingId=b&eBP=c'],
  ]) assert.equal(id(a), id(b), b);
});

test('URLs with only tracking params keep the id already stored for them', () => {
  assert.equal(id('https://example.com/jobs/1?utm_source=a'), createHash('sha256').update('example.com/jobs/1').digest('hex'));
});
