const $ = (id) => document.getElementById(id);

async function render() {
  const { enabled = true, token } = await chrome.storage.local.get(['enabled', 'token']);
  const { attempt } = await chrome.storage.local.get('attempt');
  $('status').textContent = !token ? 'Not connected: open Settings and paste the token from AutoApply → Automation.' : attempt ? `Working: ${attempt.title} (${attempt.phase})` : enabled ? 'Waiting for submissions.' : 'Submissions off in this browser.';
  $('toggle').textContent = enabled ? 'Stop taking submissions' : 'Take submissions';
}

$('toggle').onclick = async () => {
  const { enabled = true } = await chrome.storage.local.get('enabled');
  await chrome.storage.local.set({ enabled: !enabled });
  render();
};
$('opts').onclick = () => chrome.runtime.openOptionsPage();
$('send').onclick = async () => {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  $('status').textContent = 'Sending…';
  const r = await chrome.runtime.sendMessage({ type: 'send-jobs', tabId: tab.id });
  $('status').textContent = r?.error ? `Error: ${r.error}` : `Sent: ${r.new} new, ${r.updated} updated, ${r.duplicates} duplicates, ${r.invalid} skipped.`;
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
  const { api = 'http://localhost:3001/api', token } = await chrome.storage.local.get(['api', 'token']);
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
  if (!s.sites.length) return void ($('status').textContent = 'Pick at least one site.');
  await chrome.storage.local.set({ search: s });
  const urls = globalThis.__aaSearch.urls(s);
  // focusing a tab closes this popup (and this script): open all in background, focus the first last
  const tabs = [];
  for (const site of s.sites) tabs.push(await chrome.tabs.create({ url: urls[site], active: false }));
  await chrome.tabs.update(tabs[0].id, { active: true });
};
