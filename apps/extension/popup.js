const $ = (id) => document.getElementById(id);
// tone = left stripe colour in ui.css; the text always carries the meaning too
const say = (text, tone = '') => {
  $('status').textContent = text;
  $('status').dataset.tone = tone;
};
const JOB_SITES = /(^|\.)(linkedin\.com|indeed\.com|careerhound\.io|ycombinator\.com|workatastartup\.com)$/;

async function render() {
  const { enabled = true, token } = await chrome.storage.local.get(['enabled', 'token']);
  const { attempt } = await chrome.storage.local.get('attempt');
  if (!token) say('Not connected: open Settings and paste the token from AutoApply → Automation.', 'warn');
  else if (attempt) say(`Working: ${attempt.title} (${attempt.phase})`, 'busy');
  else if (enabled) say('Connected. Waiting for submissions.', 'ok');
  else say('Submissions off in this browser.');
  $('toggle').checked = enabled;
  // "Send jobs" only reads supported job sites: say so up front instead of failing after the click
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  let onJobSite = false;
  try {
    onJobSite = JOB_SITES.test(new URL(tab?.url ?? '').hostname);
  } catch {
    // no readable URL (new tab, chrome:// page)
  }
  $('send').disabled = !token || !onJobSite;
  $('send-hint').textContent = !token ? '' : onJobSite ? 'Imports every job listed on the current tab.' : 'Open LinkedIn, Indeed, CareerHound or YC jobs to send jobs.';
}

$('toggle').onchange = async (e) => {
  await chrome.storage.local.set({ enabled: e.target.checked });
  render();
};
$('opts').onclick = () => chrome.runtime.openOptionsPage();
$('send').onclick = async () => {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  say('Sending…', 'busy');
  $('send').disabled = true;
  const r = await chrome.runtime.sendMessage({ type: 'send-jobs', tabId: tab.id });
  $('send').disabled = false;
  if (r?.error) say(`Error: ${r.error}`, 'error');
  else say(`Sent: ${r.new} new, ${r.updated} updated, ${r.duplicates} duplicates, ${r.invalid} skipped.`, 'ok');
};
render();

// "Search jobs" (ADR 0018): saved form → one result tab per chosen site
const form = $('search');
const LEVELS = ['internship', 'entry', 'associate', 'mid-senior', 'director', 'executive'];
const MULTI = ['workModes', 'seniority', 'jobTypes', 'sites'];

function readForm() {
  const f = new FormData(form);
  return { keywords: f.get('keywords'), location: f.get('location'), posted: f.get('posted'), ...Object.fromEntries(MULTI.map((k) => [k, f.getAll(k)])) };
}
function fillForm(s) {
  for (const k of ['keywords', 'location', 'posted']) form.elements[k].value = s[k] ?? '';
  for (const k of MULTI) for (const cb of form.querySelectorAll(`[name="${k}"]`)) cb.checked = (s[k] ?? []).includes(cb.value);
}

/** First use: start from profile preferences; no token / API down → blank form. */
async function fromProfile() {
  const { api = 'http://localhost:4561/api', token } = await chrome.storage.local.get(['api', 'token']);
  const base = { sites: ['linkedin', 'indeed', 'careerhound', 'yc'] };
  if (!token) return base;
  try {
    const res = await fetch(`${api.replace(/\/+$/, '')}/profile`, { headers: { authorization: `Bearer ${token}` } });
    const p = res.ok ? ((await res.json()).preferences?.data ?? {}) : {};
    const lc = (p.seniority ?? []).join(' ').toLowerCase();
    return {
      ...base,
      keywords: (p.titles ?? []).map((t) => (t.includes(' ') ? `"${t}"` : t)).join(' OR '),
      location: p.countries?.[0] ?? '',
      workModes: p.workModes ?? [],
      jobTypes: p.employmentTypes ?? [],
      seniority: LEVELS.filter((l) => lc.includes(l) || (l === 'mid-senior' && /\b(mid|senior)\b/.test(lc))),
    };
  } catch {
    return base;
  }
}

chrome.storage.local.get('search').then(async ({ search }) => fillForm(search ?? (await fromProfile())));

form.onsubmit = async (e) => {
  e.preventDefault();
  const s = readForm();
  if (!s.sites.length) return void say('Pick at least one site.', 'warn');
  await chrome.storage.local.set({ search: s });
  const urls = globalThis.__aaSearch.urls(s);
  // focusing a tab closes this popup (and this script): open all in background, focus the first last
  const tabs = [];
  for (const site of s.sites) tabs.push(await chrome.tabs.create({ url: urls[site], active: false }));
  await chrome.tabs.update(tabs[0].id, { active: true });
};
