// search.js URL builder (param codes checked live 2026-11-27).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';

const ctx = { URL };
ctx.globalThis = ctx;
vm.runInNewContext(readFileSync(new URL('../search.js', import.meta.url), 'utf8'), ctx);
const urls = (p) => ctx.__aaSearch.urls(p);
const q = (u) => Object.fromEntries([...new URL(u).searchParams.keys()].map((k) => [k, new URL(u).searchParams.getAll(k).join('|')]));

test('empty params → bare search pages', () => {
  assert.deepEqual({ ...urls({}) }, {
    linkedin: 'https://www.linkedin.com/jobs/search/',
    indeed: 'https://www.indeed.com/jobs',
    careerhound: 'https://www.careerhound.io/search',
    yc: 'https://www.workatastartup.com/jobs',
  });
});

test('full params map to each site', () => {
  const r = urls({
    keywords: ' Backend Engineer ',
    location: 'Pakistan',
    posted: '7',
    workModes: ['remote', 'hybrid'],
    seniority: ['mid-senior', 'director', 'executive'],
    jobTypes: ['full_time', 'freelance', 'contract'],
  });
  assert.deepEqual(q(r.linkedin), { keywords: 'Backend Engineer', location: 'Pakistan', f_WT: '2,3', f_TPR: 'r604800', f_E: '4,5,6', f_JT: 'F,C' });
  assert.equal(new URL(r.indeed).host, 'pk.indeed.com');
  assert.deepEqual(q(r.indeed), { q: 'Backend Engineer', fromage: '7', jt: 'fulltime', explvl: 'SENIOR_LEVEL', remotejob: '032b3046-06a3-4876-8dfd-474eb5e7ed11' });
  assert.deepEqual(q(r.careerhound), {
    q: 'Backend Engineer',
    'date-posted': '1-week-ago',
    'work-arrangement': 'remote-ok|remote-solely|hybrid',
    'experience-level': '5-to-10|10-plus',
    'employment-type': 'full-time|contractor',
  });
  assert.deepEqual(q(r.yc), { role: 'eng' });
});

test('YC: role guessed from keywords, unknown → no role', () => {
  const role = (k) => new URL(urls({ keywords: k }).yc).searchParams.get('role');
  assert.equal(role('"Product Designer" OR "UX"'), 'design');
  assert.equal(role('Product Manager'), 'product');
  assert.equal(role('"Full Stack" OR "Product Engineer"'), 'eng');
  assert.equal(role('Account Executive'), 'sales');
  assert.equal(role('Chef'), null);
});

test('Indeed: country domain from location; city keeps l; unknown country → www', () => {
  assert.equal(urls({ location: 'Lahore, Pakistan' }).indeed, 'https://pk.indeed.com/jobs?l=Lahore%2C+Pakistan');
  assert.equal(urls({ location: 'united kingdom' }).indeed, 'https://uk.indeed.com/jobs');
  assert.equal(urls({ location: 'Austin, TX' }).indeed, 'https://www.indeed.com/jobs?l=Austin%2C+TX');
});

test('Indeed: no remote → no remotejob; onsite only adds nothing', () => {
  assert.deepEqual(q(urls({ workModes: ['onsite'], seniority: ['entry'] }).indeed), { explvl: 'ENTRY_LEVEL' });
});
