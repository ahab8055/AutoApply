---
type: decision
status: accepted
date: 2026-11-25
supersedes: "[[decisions/0009-auto-apply]] (worker part only)"
---
# Submissions run in a Chrome extension in the user's own browser

## Context
First real Ashby submission from the Playwright worker: "Your application submission was flagged as possible spam". Playwright Chrome (`--enable-automation`, `navigator.webdriver`, separate profile) gets a low invisible-reCAPTCHA score. User (2026-11-25): build an extension they install, controlled by AutoApply, that submits and also collects jobs (LinkedIn, Indeed). Fill slowly and like a human; on any CAPTCHA just notify.

## Options
- A — Patch Playwright (stealth flags, user's real profile). Arms race; can't drive the profile Chrome has open.
- B — MV3 extension in the user's Chrome; pulls work from the API over HTTP. ✅

## Decision
B. API keeps every invariant (slots, quota, pause, idempotent `onResult`, sweep). `POST /api/extension/next` = `boss.fetch('application.submit')` + complete; owner/`startBy`/pause checked there (late/paused → `needs_user`, slot released). `result` → `onResult` for the caller's own attempt only. `answers` → saved answers from fields the user filled during handoff. `jobs` → LinkedIn/Indeed import.
Auth: bearer = a 90-day row in `sessions` (`POST /auth/extension-token`, shown once on `/automation`); `SessionGuard` accepts bearer or cookie.
Extension (`apps/extension`, plain JS, no build): SW polls every 30 s (2 s while busy), state in `chrome.storage.session`, payload never stored. `fill.js` = DOM port of the old worker adapters, human pacing (4–9 s reading, per-key typing 45–160 ms, 0.7–2.2 s between fields, 3–8 s before Submit). CAPTCHA / security code / Ashby "flagged as possible spam" → handoff: tab focused + Chrome notification, never bypassed. Capture-phase submit listener → `clicked` → no-confirmation = `uncertain` (Invariant 6). Playwright submit code deleted from the worker.
Jobs: popup "Send jobs on this page" reads only visible cards + open description (Invariant 7: user click, no crawling). Company-site link to Greenhouse/Ashby/Lever → fetched from that board (auto-apply works); else stored as source `linkedin`/`indeed` (match only).

## Consequences
- Extension must be loaded + connected; Chrome must be open for submissions.
- Synthetic events are `isTrusted=false`; a strict reCAPTCHA can still flag → handoff, the user submits.
- SW asleep during page load loses the in-memory payload → attempt released after 6 min (safe direction).
- LinkedIn/Indeed selectors drift; cards carry no description → weaker match until the job is opened.
