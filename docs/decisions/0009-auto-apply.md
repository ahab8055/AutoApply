---
type: decision
status: accepted
date: 2026-11-25
supersedes:
---
# Auto apply: API owns slots, worker is a browser, handoff instead of bypass

## Context
PRD §5.10–5.11, Invariants 1, 2, 5, 6. Worker runs on host (headed Playwright, ADR 0001), has no DB schema and can't read the Docker `storage` volume. User chose (2026-11-25): **Submit button per application** (auto-sweep → Phase 9 with pause); resume = **tailored DOCX, else master**.

## Options
- A — Worker talks to DB directly. Duplicates schema + invariant logic in two apps.
- B — API reserves/settles in transactions; worker only fills + reports via pg-boss (`application.submit` → `application.result`). ✅
- Greenhouse Job Board API POST: needs the employer's API key → not available. Hosted form via Playwright ✅.

## Decision
B. `submission_days` row per user per Asia/Karachi day, locked `FOR UPDATE`; reserve iff `reserved + submitted + uncertain < 15` (unverified attempts keep their slot). Lock order: application row → day row. `submission_attempts` row per click; `onResult` idempotent (settles only `submitting`). Outcomes: verified → submitted; needs_user (nothing clicked) → slot released, app `needs_user` (user may Submit again); uncertain (Submit clicked, no confirmation) → slot kept, app `uncertain`, only the user resolves. Worker must start within 10 min (`startBy`), sweep marks attempts >30 min old uncertain. Submit queue `retryLimit: 0`. Answers/re-prepare locked while submitting/submitted/uncertain.
Worker: real Chrome (`channel: chrome`), persistent profile `~/.autoapply/browser`. Checks every reviewed field exists in the DOM, fills by id (`demographic_<id>` → `<id>`, `location` → `candidate-location` combobox, selects by option label), uploads resume. Any blocker (empty DOM-required field, fill error, visible CAPTCHA/security code) → **handoff**: window stays open 10 min for the user to finish and click Submit; a capture-phase submit/click listener marks "clicked" so a user submit is never reported as "not submitted". Verified = `/confirmation` URL or "thank you for applying" text.

## Consequences
- Hosted form has required fields the board API omits (`country` phone code, `candidate-location`) → most first runs hand off; fix in mapping later.
- Email confirmation not checked (page only).
- `submit.test.ts` runs against the dev DB (temp user, cascade delete); its sweep step can mark a real in-flight attempt uncertain (safe direction).
