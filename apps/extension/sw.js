// AutoApply extension service worker (ADR 0014). Pulls one submission at a time from the API, runs it in a normal
// tab of the user's own Chrome, reports the outcome. The API owns slots, limits and pause; this is only a browser.
// State lives in chrome.storage.local: MV3 workers sleep and the extension may be reloaded mid-attempt; the attempt must
// survive both (session storage is wiped on reload → attempt forgotten, stuck 'submitting' until the API sweep).

const DEFAULT_API = 'http://localhost:3001/api';
const AUTO_MS = 5 * 60_000; // after our Submit click, wait this long for confirmation
const HANDOFF_MS = 10 * 60_000; // user gets this long to finish a handed-off form
const FILL_MS = 20 * 60_000; // human-paced fill + slow page load upper bound

async function settings() {
  const { api = DEFAULT_API, token = '', enabled = true } = await chrome.storage.local.get(['api', 'token', 'enabled']);
  return { api: api.replace(/\/+$/, ''), token, enabled };
}

async function call(path, body) {
  const { api, token } = await settings();
  if (!token) throw new Error('Not connected: paste a token in the extension options');
  const res = await fetch(`${api}${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
    body: JSON.stringify(body ?? {}),
  });
  if (!res.ok) throw new Error(`${path}: HTTP ${res.status} ${(await res.text()).slice(0, 200)}`);
  return res.json();
}

const getAttempt = async () => (await chrome.storage.local.get('attempt')).attempt ?? null;
const setAttempt = (a) => (a ? chrome.storage.local.set({ attempt: a }) : chrome.storage.local.remove('attempt'));
async function update(patch) {
  const a = await getAttempt();
  if (a) await setAttempt({ ...a, ...patch });
}

function notifyUser(title, message) {
  chrome.notifications.create({ type: 'basic', iconUrl: 'icon.png', title, message, priority: 2, requireInteraction: true });
}

async function focus(tabId) {
  const tab = await chrome.tabs.update(tabId, { active: true, pinned: false }).catch(() => null);
  if (tab) await chrome.windows.update(tab.windowId, { focused: true }).catch(() => {});
}

/** Report once; the API settles the slot. Never retried as a new submission (Invariant 6). */
async function finish(outcome, detail, confirmation = null) {
  const a = await getAttempt();
  if (!a) return;
  await setAttempt(null);
  const r = { attemptId: a.attemptId, outcome, detail: String(detail).slice(0, 2000), confirmation: confirmation?.slice(0, 2000) ?? null };
  for (let i = 0; i < 5; i++) {
    try {
      await call('/extension/result', r);
      break;
    } catch (e) {
      console.warn('[autoapply] report failed', e);
      await new Promise((res) => setTimeout(res, 2000 * (i + 1)));
    }
  } // still failing → API sweep marks it uncertain; never resubmitted
  if (outcome === 'verified') {
    notifyUser('Application submitted', a.title);
    chrome.tabs.remove(a.tabId).catch(() => {}); // done: no pinned tabs piling up
  }
  else if (outcome === 'needs_user') notifyUser('Not submitted', `${a.title}: ${detail}`);
  else notifyUser('Check this application', `${a.title}: submitted but no confirmation seen. Resolve it in AutoApply.`);
}

async function inject(tabId) {
  await chrome.scripting.executeScript({ target: { tabId }, files: ['fill.js'] });
}

async function start(p) {
  // pinned + in the background: out of the way until it needs the user (handoff focuses it)
  const tab = await chrome.tabs.create({ url: p.applyUrl, active: false, pinned: true });
  await setAttempt({ attemptId: p.attemptId, tabId: tab.id, title: p.applyUrl, phase: 'loading', clicked: false, since: Date.now() });
  // wait for the page, then hand it the payload; payload (resume + answers) is passed in memory only, never stored
  const loaded = await new Promise((resolve) => {
    const t = setTimeout(() => (chrome.tabs.onUpdated.removeListener(on), resolve(false)), 5 * 60_000);
    const on = (id, info) => {
      if (id === tab.id && info.status === 'complete') {
        clearTimeout(t);
        chrome.tabs.onUpdated.removeListener(on);
        resolve(true);
      }
    };
    chrome.tabs.onUpdated.addListener(on);
  });
  if (!loaded) return finish('needs_user', 'Page did not load within 5 min; nothing was submitted');
  const [{ result: title } = {}] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: () => document.title }).catch(() => []);
  await update({ phase: 'filling', title: title || p.applyUrl, since: Date.now() });
  await inject(tab.id);
  // run() reports through messages; don't await it (fill takes minutes and the worker may sleep)
  chrome.scripting.executeScript({ target: { tabId: tab.id }, func: (payload) => void globalThis.__aaFill.run(payload), args: [p] }).catch((e) => finish('needs_user', `Could not start filling: ${e.message}`));
}

/** One step: watch the active attempt, or pull the next one. Called by the alarm and a short loop while busy. */
let ticking = false;
async function tick() {
  if (ticking) return;
  ticking = true;
  try {
    const a = await getAttempt();
    if (!a) {
      const { enabled, token } = await settings();
      if (!enabled || !token) return;
      const { payload } = await call('/extension/next');
      if (payload) await start(payload);
      return;
    }
    const tab = await chrome.tabs.get(a.tabId).catch(() => null);
    const notSubmitted = (d) => finish(a.clicked ? 'uncertain' : 'needs_user', a.clicked ? `${d} (after Submit was clicked)` : d);
    if (!tab) return notSubmitted('Browser tab was closed');
    // payload is never stored, so a worker that slept through page load can't resume: give the slot back
    if (a.phase === 'loading') return Date.now() - a.since > 6 * 60_000 ? notSubmitted('Page did not load; nothing was submitted') : undefined;
    if (a.phase === 'filling' && Date.now() - a.since > FILL_MS) return notSubmitted('Filling did not finish in time');
    // confirmation may be a new page: (re)inject before checking
    await inject(a.tabId).catch(() => {});
    const [{ result: c } = {}] = await chrome.scripting.executeScript({ target: { tabId: a.tabId }, func: () => globalThis.__aaFill?.check() }).catch(() => []);
    if (c?.confirmed) return finish('verified', a.phase === 'handoff' ? 'Submitted during handoff; confirmation seen' : 'Confirmation page seen', c.confirmation);
    if (a.phase === 'submitted' && c?.challenge) {
      await update({ phase: 'handoff', since: Date.now(), detail: c.challenge });
      await focus(a.tabId);
      notifyUser('AutoApply needs you', `${c.challenge} on ${a.title}. Finish it in the open tab.`);
      return;
    }
    if (a.phase === 'submitted' && Date.now() - a.since > AUTO_MS) return notSubmitted('No confirmation after Submit');
    if (a.phase === 'handoff' && Date.now() - a.since > HANDOFF_MS) return notSubmitted(`Needs you: ${a.detail} — not finished within 10 min`);
  } catch (e) {
    console.warn('[autoapply] tick', e);
  } finally {
    ticking = false;
  }
}

chrome.runtime.onMessage.addListener((m, sender) => {
  if (m?.type === 'send-jobs' || m?.type === 'import-job') return false; // handled below
  (async () => {
    const a = await getAttempt();
    if (!a || m?.attemptId !== a.attemptId || sender.tab?.id !== a.tabId) return;
    if (m.type === 'clicked') await update({ clicked: true });
    if (m.type === 'answers') await call('/extension/answers', { attemptId: a.attemptId, answers: m.answers }).catch((e) => console.warn('[autoapply] answers', e));
    if (m.type === 'fill-done') {
      if (m.outcome) return finish(m.outcome, m.detail);
      if (m.submitted) return update({ phase: 'submitted', since: Date.now() });
      await update({ phase: 'handoff', since: Date.now(), detail: m.detail });
      await focus(a.tabId);
      notifyUser('AutoApply needs you', `${a.title}: ${m.detail}. Finish the form and click Submit in the open tab.`);
    }
  })();
  return false;
});

// Popup "Send jobs on this page" (LinkedIn/Indeed): read-only scrape of what the user is looking at.
chrome.runtime.onMessage.addListener((m, _sender, reply) => {
  if (m?.type !== 'send-jobs') return false;
  (async () => {
    try {
      await chrome.scripting.executeScript({ target: { tabId: m.tabId }, files: ['jobs.js'] });
      const [{ result } = {}] = await chrome.scripting.executeScript({ target: { tabId: m.tabId }, func: () => globalThis.__aaJobs.scrape(location.href, document) });
      if (!result?.jobs?.length) return reply({ error: 'No jobs found on this page' });
      for (const j of result.jobs) j.applyUrl = await resolveApply(j.applyUrl);
      reply(await call('/extension/jobs', result));
    } catch (e) {
      reply({ error: e.message });
    }
  })();
  return true; // async reply
});

// Inline "AutoApply" button (inject.js): one job, user asked to apply (ADR 0017).
chrome.runtime.onMessage.addListener((m, _sender, reply) => {
  if (m?.type !== 'import-job') return false;
  (async () => {
    try {
      const job = { ...m.job, applyUrl: await resolveApply(m.job.applyUrl) };
      reply(await call('/extension/jobs', { source: m.source, jobs: [job], apply: true }));
    } catch (e) {
      reply({ error: e.message });
    }
  })();
  return true;
});

/**
 * Indeed hides the company URL behind indeed.com/applystart (a redirect). Open it in a background tab, read where it
 * lands, close it — same as the user clicking "Apply on company site". Unresolved → keep the redirect (import only).
 */
async function resolveApply(url) {
  if (!/^https:\/\/[^/]*indeed\.[a-z.]+\/applystart/i.test(url ?? '')) return url ?? '';
  const tab = await chrome.tabs.create({ url, active: false });
  const left = (u) => /^https?:/.test(u ?? '') && !/(^|\.)indeed\.[a-z.]+$/.test(new URL(u).hostname);
  const final = await new Promise((resolve) => {
    const t = setTimeout(() => (chrome.tabs.onUpdated.removeListener(on), resolve(null)), 15_000);
    const on = (id, info, tb) => {
      if (id !== tab.id || !left(info.url ?? tb.url)) return;
      clearTimeout(t);
      chrome.tabs.onUpdated.removeListener(on);
      resolve(info.url ?? tb.url);
    };
    chrome.tabs.onUpdated.addListener(on);
  });
  chrome.tabs.remove(tab.id).catch(() => {});
  return final ?? url;
}

chrome.alarms.create('tick', { periodInMinutes: 0.5 });
chrome.alarms.onAlarm.addListener((al) => al.name === 'tick' && tick());
// while an attempt runs, check every 2 s (alarms are 30 s minimum)
setInterval(async () => (await getAttempt()) && tick(), 2000);
chrome.runtime.onStartup.addListener(tick);
chrome.runtime.onInstalled.addListener(tick);
