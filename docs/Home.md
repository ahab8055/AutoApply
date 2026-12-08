---
type: moc
updated: 2026-12-08
---
# AutoApply — Home

Claude reads this first every session. Keep it short and current.

## Current state
- 2026-12-08: dashboard redesigned on branch `feat/dashboard-redesign` (uncommitted): sidebar shell, light/dark toggle, Fira fonts, home built around a "Needs you" strip, sidebar Pause, plain status labels, all other pages and the extension popup/settings/inline button restyled ([[decisions/0023-dashboard-redesign]], [[sessions/2026-12-08-dashboard-redesign]]). Checked in Chrome with real data at 1440/800/500px; Docker web image not rebuilt yet.
- 2026-12-04: `apps/worker` removed (only answered the Phase 0 ping); submissions = extension, other queues = API ([[decisions/0022-remove-worker]]).
- 2026-12-04: open-sourced (MIT) at github.com/ahab8055/AutoApply with CI, CONTRIBUTING, SECURITY ([[decisions/0021-open-source-mit]], [[sessions/2026-12-04-open-source]]).
- 2026-12-01: YC jobs (ycombinator.com/jobs + workatastartup.com) added as 4th extension site: scrape, inline button, Search ([[decisions/0020-yc-jobs]], [[sessions/2026-12-01-yc-jobs]]).
- 2026-11-30: local LLM via Ollama (`ollama/qwen3:8b` in `MATCH_MODEL`); tailor → prepare → submit now chained by queue kicks instead of waiting 5/10-min crons; run without Docker via `pnpm db:setup` + `pnpm dev`/`pnpm start` ([[decisions/0019-local-ollama-and-event-chain]], [[sessions/2026-11-30-local-llm]]).
- 2026-11-27: extension popup "Search jobs" form opens filtered LinkedIn/Indeed/CareerHound searches from saved params ([[decisions/0018-extension-search-urls]], [[sessions/2026-11-27-search-urls]]).
- 2026-11-26: "AutoApply" button injected beside external Apply links on LinkedIn/Indeed/CareerHound → click imports + applies regardless of score ([[decisions/0017-inline-import-button]], [[sessions/2026-11-26-inline-button]]).
- 2026-11-25: full automation pipeline (match → tailor → prepare → auto-submit, [[decisions/0016-auto-pipeline]]); tailored PDF matches master resume layout; extension uses pinned background tab.
- 2026-11-25: Ashby flagged the Playwright submission as spam → submissions moved to a **Chrome extension** in the user's own browser (human pacing, CAPTCHA → notify), extension also sends LinkedIn/Indeed jobs; answers reused once confirmed (sensitive too) + LLM-matched wordings ([[decisions/0014-chrome-extension-submitter]], [[decisions/0015-answer-reuse]], [[sessions/2026-11-25-extension-answers]]).
- Phase: **10 code done** (2026-11-25): Ashby forms, export/delete, redaction test, backups (daily launchd). Acceptance: [[product/Acceptance]] — only #11/#13 (real submission) open. Deployed to containers 2026-11-25 18:42 ([[sessions/2026-11-25-phase-10]]). All 10 phases code-complete; Lever forms deferred by choice.
- Phase 9 done (2026-11-25): global pause, auto-submit toggle (off), run history, notifications, application history + timeline ([[decisions/0010-pause-tracking-notifications]], [[sessions/2026-11-25-phase-9]]).
- Phase 8 code done (2026-11-25), real submission not yet run. Submit button → slot reserved (≤15/day, Karachi day) → host worker fills Greenhouse form in Chrome → verified/handoff/uncertain ([[decisions/0009-auto-apply]], [[sessions/2026-11-25-phase-8]]).
- Phase 7 done (2026-11-24). Phase 7: prepare application per job → uncertain fields to `/review` queue → answers (optionally saved by exact wording) → `ready` ([[decisions/0008-review-queue]], [[sessions/2026-11-24-phase-7]]).
- Phase 6: `GET /jobs/:id/form` detects Greenhouse form fields via board API and maps them dry-run ([[decisions/0007-form-detection-board-api]], [[sessions/2026-11-24-phase-6]]).
- Phase 5 done: tailored resume per job, fact validator, print-PDF + DOCX ([[decisions/0006-resume-tailoring]]).
- Phase 3: every non-duplicate job gets a background AI match: per-criterion score, weighted total, class, skills gap ([[decisions/0004-job-matching]]). See [[sessions/2026-11-24-phase-3]].
- Also done: HN "Who is hiring?" discovery + Ashby adapter + title filter ([[decisions/0005-hn-discovery-title-filter]], [[sessions/2026-11-24-hn-discovery]]).
- Phase 4 done (2026-11-24): dashboard stats + top matches, `/jobs` filters + Save/Ignore triage. See [[sessions/2026-11-24-phase-4]].
- Next step: load `apps/extension` unpacked, connect token from `/automation`, migrate DB (0010), one real submission with user present.

## Hard rules (never break)
See [[knowledge/Invariants]]. Short form: max 15 successful applications/day, never fabricate resume data, never guess answers, never double-submit, only verified submissions count as success.

## Open questions
- Fuzzy dedupe is exact normalized-key match; revisit if near-dupes slip through.
- Where do credentials/PII live and how are they encrypted?
- Profile has no `preferences` section yet → location/other criteria score neutral (~70). Fill preferences for better matches.
- LLM: Gemini first, then local Ollama Qwen / Groq, in `MATCH_MODEL` rotation ([[decisions/0012-llm-provider-gemini]], [[decisions/0019-local-ollama-and-event-chain]]). Qwen 8B fabrication-validator pass rate not yet measured.
- Dashboard stats are client-side over `GET /jobs` (1000 cap) → SQL count endpoint if job count grows.
- LLM alias matching can mis-match; watch `/answers` "Also used for" lists early on.
- LinkedIn/Indeed/CareerHound selectors checked live 2026-11-26; Indeed applystart redirect resolve not yet run live.
- Picked job that is a duplicate of an earlier unsupported copy (e.g. LinkedIn row before Greenhouse row) won't auto-apply: canonical row is the unsupported one.
- Greenhouse jobs on custom domains (no greenhouse.io URL) can't be form-detected yet.
- Required file/unknown fields can't be answered in the queue; fix profile/resume, then re-prepare.
- Multiselect answers aren't reusable (saved answers have one select value).
- Rescore after profile edits is manual ("Rescore all"); auto-trigger later?

- Hosted Greenhouse form requires `country` + `candidate-location` not in board API → map them from profile to avoid handoff every time?
- Email confirmation check (PRD "confirmation page/email") not built.

- Run history reads pg-boss internal `pgboss.job` → recheck on pg-boss upgrade.

- Extension redesign not yet loaded in Chrome: reload unpacked `apps/extension` and try popup + inline button once.
- Redesign unchecked: sidebar Pause click, jobs row actions, strip all-clear/offline states, resume print preview, small widths.
- Activity "recent" text still shows raw state names (`needs_user:`); comes from the API.

## Map
| Area | Note |
|---|---|
| Product | [[PRD]], [[product/Project Plan]], [[product/MVP Scope]], [[product/Glossary]] |
| Architecture | [[architecture/Overview]] |
| Decisions | [[decisions/_Decisions Index]] |
| Knowledge | [[knowledge/Invariants]], [[knowledge/Gotchas]] |
| Sessions | [[sessions/_Sessions Index]] |
