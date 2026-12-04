// fill.js against saved live forms (scripts stripped: static DOM, nothing can submit). Ported from the old worker tests.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, before, test } from 'node:test';
import { chromium } from 'playwright';

const fill = new URL('../fill.js', import.meta.url).pathname;
const GH = 'https://job-boards.greenhouse.io/discord/jobs/8945979002';
const ASHBY = 'https://jobs.ashbyhq.com/solace/19759414-954f-48f7-a8d8-aaf1ae195122/application';
const html = { [GH]: readFileSync(new URL('fixtures/gh-discord-form.html', import.meta.url), 'utf8'), [ASHBY]: readFileSync(new URL('fixtures/ashby-solace-form.html', import.meta.url), 'utf8') };
let browser;
before(async () => (browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL ?? 'chrome', headless: true })));
after(() => browser.close());

async function open(url) {
  const p = await browser.newPage();
  await p.route('**/*', (r) => (r.request().url() === url ? r.fulfill({ contentType: 'text/html', body: html[url] }) : r.abort()));
  await p.goto(url);
  await p.addScriptTag({ path: fill });
  return p;
}
const f = (name, label, type = 'text', required = true) => ({ name, label, type, required, options: [] });
const payload = (o) => ({
  attemptId: '00000000-0000-4000-8000-000000000000',
  values: {},
  fields: [],
  resume: { filename: 'cv.docx', mimeType: 'application/octet-stream', base64: Buffer.from('cv').toString('base64') },
  startBy: new Date(Date.now() + 60_000).toISOString(),
  ...o,
});
/** run fill.js in the page; returns its result + every message it sent */
const run = (p, pl) =>
  p.evaluate(async (pl) => {
    const sent = [];
    const r = await globalThis.__aaFill.run(pl, { fast: true, readyMs: 2000, send: (m) => sent.push(m) });
    return { r, sent };
  }, pl);

test('names → Greenhouse DOM ids; confirmation detection', async () => {
  const p = await open(GH);
  const out = await p.evaluate(() => {
    const F = globalThis.__aaFill;
    return [F.ghId('demographic_4033064002'), F.ghId('location'), F.isConfirmation('https://x/jobs/1/confirmation', ''), F.isConfirmation('https://x', 'Thanks for applying to Solace!'), F.isConfirmation('https://x', 'Submit application')];
  });
  assert.deepEqual(out, ['4033064002', 'candidate-location', true, true, false]);
  await p.close();
});

test('Greenhouse: form changed since review → needs_user, nothing clicked', async () => {
  const p = await open(GH);
  const { r, sent } = await run(p, payload({ ats: 'greenhouse', applyUrl: GH, fields: [f('first_name', 'First Name'), f('question_999', 'Gone question')], values: { first_name: 'Ada', question_999: 'x' } }));
  assert.equal(r.outcome, 'needs_user');
  assert.match(r.detail, /not found: Gone question/);
  assert.ok(!sent.some((m) => m.type === 'clicked'));
  await p.close();
});

test('Greenhouse: fills text + resume; DOM-only required fields hand off without submitting', async () => {
  const p = await open(GH);
  const fields = [f('first_name', 'First Name'), f('last_name', 'Last Name'), f('email', 'Email'), f('question_39257324002', 'LinkedIn Profile', 'text', false), f('resume', 'Resume/CV', 'file', false)];
  const values = { first_name: 'Ada', last_name: 'Lovelace', email: 'ada@example.com', question_39257324002: 'https://linkedin.com/in/ada' };
  const { r, sent } = await run(p, payload({ ats: 'greenhouse', applyUrl: GH, fields, values }));
  assert.equal(r.handoff, true);
  assert.match(r.detail, /Country: required, no value/);
  assert.ok(!sent.some((m) => m.type === 'clicked'));
  assert.equal(await p.inputValue('#first_name'), 'Ada');
  assert.equal(await p.inputValue('#question_39257324002'), 'https://linkedin.com/in/ada');
  assert.equal(await p.locator('#resume').evaluate((el) => el.files?.[0]?.name), 'cv.docx');
  await p.close();
});

test('handoff: user answers a question we had no value for, submits → clicked + answer captured', async () => {
  const p = await open(GH);
  const fields = [f('first_name', 'First Name'), f('question_39257324002', 'LinkedIn Profile', 'text', false)];
  await p.evaluate(() => {
    window.__sent = [];
    // the static fixture can't really submit
    document.querySelector('#application-form').addEventListener('submit', (e) => e.preventDefault());
  });
  await p.evaluate((pl) => globalThis.__aaFill.run(pl, { fast: true, readyMs: 2000, submit: false, send: (m) => window.__sent.push(m) }), payload({ ats: 'greenhouse', applyUrl: GH, fields, values: { first_name: 'Ada' } }));
  await p.fill('#question_39257324002', 'https://linkedin.com/in/ada');
  await p.locator('#application-form button[type=submit]').click();
  const sent = await p.evaluate(() => window.__sent);
  assert.ok(sent.some((m) => m.type === 'clicked'));
  assert.deepEqual(sent.find((m) => m.type === 'answers')?.answers, [{ fieldName: 'question_39257324002', value: 'https://linkedin.com/in/ada' }]);
  await p.close();
});

test('Ashby: fills text, textarea, resume; unanswered required questions hand off', async () => {
  const p = await open(ASHBY);
  const LINKEDIN = 'fb7501bf-c0f0-4979-b42c-c9a09cecc243';
  const WHY = 'c232eb6e-03ce-4f0d-9fb1-d193355f9ea8';
  const fields = [f('full_name', 'Name'), f('email', 'Email'), f('resume', 'Resume', 'file'), f(LINKEDIN, 'LinkedIn Profile'), f(WHY, 'Why Solace?', 'textarea')];
  const values = { full_name: 'Ada Lovelace', email: 'ada@example.com', [LINKEDIN]: 'https://linkedin.com/in/ada', [WHY]: 'Because.' };
  const { r } = await run(p, payload({ ats: 'ashby', applyUrl: ASHBY, fields, values }));
  assert.equal(r.handoff, true);
  assert.match(r.detail, /Are you authorized to work in the United States\?: required, no value/);
  assert.doesNotMatch(r.detail, /\bName: required/);
  assert.equal(await p.inputValue('[name="_systemfield_name"]'), 'Ada Lovelace');
  assert.equal(await p.inputValue(`[name="${WHY}"]`), 'Because.');
  assert.equal(await p.locator('[data-field-path="_systemfield_resume"] input[type=file]').evaluate((el) => el.files?.[0]?.name), 'cv.docx');
  await p.close();
});

test('Ashby "flagged as possible spam" counts as a challenge', async () => {
  const p = await open(ASHBY);
  await p.evaluate(() => document.body.insertAdjacentHTML('beforeend', '<div>Your application submission was flagged as possible spam.</div>'));
  assert.equal(await p.evaluate(() => globalThis.__aaFill.check().challenge), 'spam check');
  await p.close();
});

test('location: profile "City, Country" picks the live option naming that city + country', async () => {
  const p = await open(GH);
  // option lists as shown live 2026-12-02 (Ashby clickhouse, Greenhouse blackcanyonconsulting) for "Lahore"
  const r = await p.evaluate(() => {
    const m = globalThis.__aaFill.place('Lahore, Pakistan');
    const ashby = ['Lahorefla, Sassandra-Marahoué, Ivory Coast', 'Lahore, Punjab, Pakistan', 'Lahor, Khyber Pakhtunkhwa, Pakistan'];
    const gh = ['Khaje Lahore Bigha, Bihar, India', 'Lahore, Virginia, United States', 'Lahore Cantt, Punjab, Pakistan', 'Lahore, Punjab, Pakistan'];
    return [ashby.find(m), gh.find(m), ['Lahore, Virginia, United States'].find(m) ?? null];
  });
  await p.close();
  assert.deepEqual(r, ['Lahore, Punjab, Pakistan', 'Lahore, Punjab, Pakistan', null]);
});
