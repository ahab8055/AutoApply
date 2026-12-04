// jobs.js scraper on small LinkedIn/Indeed card markup (selectors as of 2026-11; they drift).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, before, test } from 'node:test';
import { chromium } from 'playwright';

const jobsJs = readFileSync(new URL('../jobs.js', import.meta.url), 'utf8');
let browser;
before(async () => (browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL ?? 'chrome', headless: true })));
after(() => browser.close());

async function scrape(url, body) {
  const p = await browser.newPage();
  await p.setContent(`<body>${body}</body>`);
  await p.evaluate(jobsJs);
  const r = await p.evaluate((u) => globalThis.__aaJobs.scrape(u, document), url);
  await p.close();
  return r;
}

test('LinkedIn search: cards → jobs, open job gets its description', async () => {
  const r = await scrape(
    'https://www.linkedin.com/jobs/search/?currentJobId=111',
    `<ul>
      <li data-occludable-job-id="111"><a class="job-card-list__title" href="/jobs/view/111/"><strong>Backend Engineer</strong></a>
        <div class="artdeco-entity-lockup__subtitle">Acme</div><div class="artdeco-entity-lockup__caption">Remote</div></li>
      <li data-occludable-job-id="222"><a class="job-card-list__title" href="/jobs/view/222/"><strong>Frontend Engineer</strong></a>
        <div class="artdeco-entity-lockup__subtitle">Beta</div></li>
      <li data-occludable-job-id="333"></li>
    </ul>
    <div class="jobs-description__content">Build APIs.</div>`,
  );
  assert.equal(r.source, 'linkedin');
  assert.deepEqual(r.jobs.map((j) => [j.externalId, j.title, j.company, j.location, j.url, j.description]), [
    ['111', 'Backend Engineer', 'Acme', 'Remote', 'https://www.linkedin.com/jobs/view/111/', 'Build APIs.'],
    ['222', 'Frontend Engineer', 'Beta', '', 'https://www.linkedin.com/jobs/view/222/', ''],
  ]);
});

test('LinkedIn 2026-11 layout: componentkey cards, nested duplicates collapse', async () => {
  const card = (id, t, c, l) => `<div componentkey="job-card-component-ref-${id}"><div componentkey="job-card-component-ref-${id}"><p><span>Selected, ${t}</span><span aria-hidden="true">${t}</span></p><div><p>${c}</p></div><p>${l}</p><p><span>Posted 2 months ago</span></p></div></div>`;
  const r = await scrape(
    'https://www.linkedin.com/jobs/search-results/?currentJobId=1&keywords=x',
    card(1, 'Full Stack Engineer', 'Aurify, LLC', 'South Korea (Remote)') + card(2, 'Software Engineer', 'LongWave', 'Japan (Remote)') + '<div componentkey="JobDetails_AboutTheJob_x">About the job Build things.</div>',
  );
  assert.deepEqual(r.jobs.map((j) => [j.externalId, j.title, j.company, j.location, j.description]), [
    ['1', 'Full Stack Engineer', 'Aurify, LLC', 'South Korea (Remote)', 'Build things.'],
    ['2', 'Software Engineer', 'LongWave', 'Japan (Remote)', ''],
  ]);
});

test('Indeed search: cards → jobs, open job gets description + company-site apply link', async () => {
  const r = await scrape(
    'https://pk.indeed.com/jobs?q=engineer&vjk=abc',
    `<div class="job_seen_beacon"><a data-jk="abc"><span title="Data Engineer">Data Engineer</span></a>
       <span data-testid="company-name">Gamma</span><div data-testid="text-location">Lahore</div></div>
     <div class="job_seen_beacon"><a data-jk="def"><span title="QA">QA</span></a></div>
     <div id="jobDescriptionText">SQL daily.</div>
     <div id="applyButtonLinkContainer"><a href="https://job-boards.greenhouse.io/gamma/jobs/9">Apply on company site</a></div>`,
  );
  assert.equal(r.source, 'indeed');
  assert.deepEqual(r.jobs, [
    { externalId: 'abc', title: 'Data Engineer', company: 'Gamma', location: 'Lahore', url: 'https://www.indeed.com/viewjob?jk=abc', description: 'SQL daily.', applyUrl: 'https://job-boards.greenhouse.io/gamma/jobs/9' },
  ]);
});

test('LinkedIn: company-site Apply (safety/go wrapper) → open job applyUrl', async () => {
  const card = (id, t) => `<div componentkey="job-card-component-ref-${id}"><p><span aria-hidden="true">${t}</span></p><p>Acme</p><p>Lahore</p></div>`;
  const r = await scrape(
    'https://www.linkedin.com/jobs/search-results/?currentJobId=7',
    card(7, 'Engineer') + card(8, 'Other') +
      '<a aria-label="Apply on company website" href="https://www.linkedin.com/safety/go/?url=https%3A%2F%2Fjobs.ashbyhq.com%2Facme%2Fabc&urlhash=x">Apply</a>',
  );
  assert.deepEqual(r.jobs.map((j) => [j.externalId, j.applyUrl]), [['7', 'https://jobs.ashbyhq.com/acme/abc'], ['8', '']]);
});

test('Indeed: applystart link, no vjk → open job from its jk', async () => {
  const r = await scrape(
    'https://pk.indeed.com/jobs?q=engineer',
    `<div class="job_seen_beacon"><a data-jk="k1"><span title="Dev">Dev</span></a><span data-testid="company-name">Delta</span></div>
     <a href="https://pk.indeed.com/applystart?jk=k1&from=vj">Apply on company site</a>`,
  );
  assert.deepEqual(r.jobs.map((j) => [j.externalId, j.applyUrl]), [['k1', 'https://pk.indeed.com/applystart?jk=k1&from=vj']]);
});

test('CareerHound search: cards with direct ATS Apply links', async () => {
  const card = (id, t, c, href, apply) => `<article data-testid="job-card" data-job-id="${id}"><h3><a href="${href}">${t}</a></h3><p class="truncate">${c}</p><p class="line-clamp-5">Great team.</p><footer><a href="${apply}" target="_blank">Apply</a></footer></article>`;
  const r = await scrape(
    'https://www.careerhound.io/search',
    card('c1', 'Backend Engineer', 'Acme', 'https://job-boards.greenhouse.io/acme/jobs/1', 'https://job-boards.greenhouse.io/acme/jobs/1') + '<article data-job-id="c2"><h3>No link</h3></article>',
  );
  assert.equal(r.source, 'careerhound');
  assert.deepEqual(r.jobs, [
    { externalId: 'c1', title: 'Backend Engineer', company: 'Acme', location: '', url: 'https://job-boards.greenhouse.io/acme/jobs/1', description: 'Great team.', applyUrl: 'https://job-boards.greenhouse.io/acme/jobs/1' },
  ]);
});

test('YC ycombinator.com/jobs: li cards, batch stripped from company', async () => {
  const card = (co, id, t, loc) => `<li><div><div><a href="/companies/${co}"><img></a></div><div><a href="/companies/${co}"><span>${co} (W19)</span><span>•</span><span>tagline</span></a>
    <a href="/companies/${co}/jobs/${id}-slug?x=1">${t}</a><div><div>Full-time</div><div>•</div><div>Remote (US)</div></div></div></div>
    <div><a href="https://account.ycombinator.com/authenticate">Apply</a></div></li>`;
  const r = await scrape('https://www.ycombinator.com/jobs', `<ul>${card('middesk', 'gjYyOLh', 'Software Engineer', 'x')}${card('seal', 'Ab12', 'FDE', 'x')}</ul>`);
  assert.equal(r.source, 'yc');
  assert.deepEqual(r.jobs.map((j) => [j.externalId, j.title, j.company, j.location, j.url]), [
    ['gjYyOLh', 'Software Engineer', 'middesk', 'Remote (US)', 'https://www.ycombinator.com/companies/middesk/jobs/gjYyOLh-slug'],
    ['Ab12', 'FDE', 'seal', 'Remote (US)', 'https://www.ycombinator.com/companies/seal/jobs/Ab12-slug'],
  ]);
});

test('YC ycombinator.com job page: JSON-LD JobPosting', async () => {
  const ld = { '@type': 'JobPosting', title: 'Software Engineer', hiringOrganization: { name: 'Middesk' }, jobLocation: [{ address: { addressLocality: 'New York' } }, { address: { addressLocality: 'San Francisco' } }] };
  const r = await scrape(
    'https://www.ycombinator.com/companies/middesk/jobs/gjYyOLh-software-engineer?ref=x',
    `<script type="application/ld+json">${JSON.stringify(ld)}</script><h1>Software Engineer</h1><div class="prose">Build APIs.</div><a href="/apply">Apply</a>`,
  );
  assert.deepEqual(r.jobs, [
    { externalId: 'gjYyOLh', title: 'Software Engineer', company: 'Middesk', location: 'New York / San Francisco', url: 'https://www.ycombinator.com/companies/middesk/jobs/gjYyOLh-software-engineer', description: 'Build APIs.', applyUrl: '' },
  ]);
});

test('YC workatastartup.com: card links + job page', async () => {
  const card = (id, co, t) => `<a href="/jobs/${id}"><div><span></span><div><p>${co}</p><p>tagline</p></div></div><div><h3><span>${t}</span></h3><p>Full-time · San Francisco</p></div></a>`;
  const list = await scrape('https://www.workatastartup.com/jobs', card(72351, 'Instawork', 'ML Engineer') + card(60110, 'Ironclad', 'SWE') + '<a href="/jobs/v2?role=eng">Engineering</a>');
  assert.deepEqual(list.jobs.map((j) => [j.externalId, j.title, j.company, j.location, j.url]), [
    ['72351', 'ML Engineer', 'Instawork', 'Full-time · San Francisco', 'https://www.workatastartup.com/jobs/72351'],
    ['60110', 'SWE', 'Ironclad', 'Full-time · San Francisco', 'https://www.workatastartup.com/jobs/60110'],
  ]);
  const page = await scrape(
    'https://www.workatastartup.com/jobs/105755',
    `<section><p><a href="/companies/accord">Accord</a></p><h1>Staff Software Engineer</h1><div><div><span>Location</span><span>San Francisco, CA, US</span></div></div>
     <a href="https://account.ycombinator.com/authenticate">Apply to this role</a></section><section><div><h2>About the role</h2><div>Ship it.</div></div></section>`,
  );
  assert.deepEqual(page.jobs.map((j) => [j.externalId, j.title, j.company, j.location, j.description, j.applyUrl]), [
    ['105755', 'Staff Software Engineer', 'Accord', 'San Francisco, CA, US', 'About the role\nShip it.', ''],
  ]);
});

test('other sites: nothing', async () => {
  assert.deepEqual(await scrape('https://example.com/', '<a data-jk="x">x</a>'), { source: null, jobs: [] });
});
