---
type: architecture
status: draft
updated: 2026-11-25
---
# Architecture Overview

Stack: [[decisions/0001-tech-stack]] (accepted). Plan: [[product/Project Plan]].

```
apps/web (Next.js)  ──HTTP──>  apps/api (NestJS)  ──>  PostgreSQL (data + pg-boss queue)
                                                         ^
apps/worker (Node, host: ping only) ───────pg-boss──────┘
apps/extension (Chrome MV3, user's browser) ──HTTP /api/extension/*──> apps/api
                                                       local disk volume: resumes, generated docs
```

## Components (from [[PRD]])
- Source adapters → normalizer → dedupe
- Matcher (`LlmService`) → scores + explanations
- Resume tailor + fact validator → DOCX/PDF renderer
- Form detector + answer matcher → review queue / submitter
- Submission verifier + daily slot reservation
- Tracker, notifications, monitor + global pause

## Background jobs
- `resume.extract` (LLM) runs **inside the API process** (`ResumesService.onModuleInit`): no browser needed, schema stays in one app.
- `jobs.discover` (one job per board source) + `jobs.discover-all` (cron every 6 h) also run in the API (`JobsService`) — HTTP only. See [[decisions/0003-job-sources]].
- `jobs.match` (one per job, concurrency 1, stately) + `jobs.match-sweep` (hourly backfill of unmatched/pending) run in the API (`MatchService`). See [[decisions/0004-job-matching]].
- `application.submit` is pulled by the Chrome extension over HTTP (`POST /extension/next`), not a pg-boss worker. `apps/worker` only answers the system ping.

## Profile data
- `profile_sections`: one JSONB row per section, `verified` + `source` (manual|resume). Shapes in `packages/shared/src/profile.ts`.
- `resume_versions`: immutable uploads (file on disk, write-once `wx`, mode 0600); newest = master. Extraction result stored on the row.
- Resume → profile copy never overwrites a verified section (`profile/merge.ts`).
- `saved_answers`: typed answer (text|boolean|number|date|select), `verified`, `sensitive` (forced for work-auth/visa/legal/demographic keys), `aliases` (LLM-matched other wordings, [[decisions/0015-answer-reuse]]).

## Jobs
- `job_sources`: Greenhouse/Lever/Ashby board token per row, last run status/error/count/`last_kept`, `origin` manual|hn.
- Board runs keep only jobs whose title matches Preferences → titles (`jobs/title-filter.ts`); manual imports unfiltered.
- `jobs.hn-discover` (monthly cron + button): HN "Who is hiring?" threads → board tokens (`jobs/hn.ts`) → new sources. See [[decisions/0005-hn-discovery-title-filter]].
- `jobs`: normalized fields (`packages/shared/src/jobs.ts`), unique `(user, source, external_id)` → re-runs update, never duplicate. Original `url` kept.
- `jobs.triage` new|saved|ignored, set by `PATCH /jobs/:id`; discovery upserts never overwrite it.
- Cross-source dedupe: `dedupe_key` = normalized company|title|location; a new job matching an existing key gets `duplicate_of_id`, hidden from `GET /jobs`.
- Adapters: `apps/api/src/jobs/adapters/` (`SourceAdapter`: `fetchJobs`, `matchUrl`, `fetchOne`). Manual non-board URLs: pasted text → `llm/extract-job.ts`.

## Matching
- `job_matches`: one row per non-duplicate job: `status` pending|done|failed, `score`, `classification`, `analysis` (per-criterion score + reason, matching/missing skills), `input_hash`, `model`.
- Enqueued after every upsert (discovery + manual import) and by `POST /jobs/rescore`; the worker skips the job when `input_hash` is unchanged.
- LLM: `llm/match-job.ts`; weights + class: `match/score.ts`; PII sections never sent (`pickProfile`).

## Resume tailoring
- `POST /jobs/:id/tailor` → `resume.tailor` queue (stately, no retry, concurrency 1) → `TailorService.run`: `llm/tailor-resume.ts` → `tailor/tailor.ts` validate (+1 retry) → assemble → `tailored_resumes` (one per job). See [[decisions/0006-resume-tailoring]].
- Output: `/jobs/[id]/resume` (print → PDF), `GET /jobs/:id/tailored.docx` (`tailor/render-docx.ts`). Submissions upload a PDF (`tailor/render-pdf.ts`, dependency-free Helvetica text PDF laid out like the user's master resume; skills grouped by category via LLM `skillGroups`, every skill still validated against the profile).
- LLM rotation shared with matching: `llm/rotate.ts`. Provider by model id (`gemini-*` → Google, `ollama/*` → local Ollama on host, else Groq): `llm/model.ts` ([[decisions/0019-local-ollama-and-event-chain]]).

## Form detection
- `GET /jobs/:id/form` (dry run, no table): `forms/greenhouse-form.ts` fetches board API `?questions=true` → `DetectedField[]`; `forms/map-fields.ts` maps to profile/saved answers → state + confidence + `blocking`. See [[decisions/0007-form-detection-board-api]].
- Web: `/jobs/[id]/form`.

## Applications + review queue
- `applications` (one per job, `fields` snapshot) + `review_items` (one per application+field). `POST /jobs/:id/apply` = detect → upsert → `planReview` → status (`applications/review.ts`). Answers via `POST /review-items/:id/answer` (optional save → `saved_answers` by exact label). `ready` = Phase 8 input. See [[decisions/0008-review-queue]].
- Web: `/review`, prepare button on `/jobs/[id]/form`.

## Auto apply
- `POST /applications/:id/submit` → `SubmitService` (`submit/`): tx locks application + `submission_days` (Asia/Karachi day), reserves slot, inserts `submission_attempts`, sends `application.submit` (values, fields, resume base64). See [[decisions/0009-auto-apply]].
- Extension `fill.js` fills (human pacing) + submits + verifies, or hands off (CAPTCHA/spam check/blockers → tab focused + notification). Result → `POST /extension/result` → `onResult` settles slot. See [[decisions/0014-chrome-extension-submitter]]. `applications.sweep` (5 min) → stale attempts uncertain. `POST /applications/:id/resolve` for uncertain.
- Web: Submit / Review PDF (`GET /jobs/:id/submit-resume` = exact upload file) / Already submitted (`POST /jobs/:id/mark-submitted`: applied outside AutoApply, creates the application if none, no daily slot) / resolve on `/jobs/[id]/form`; "Today X/15" on dashboard.

## Automation control + tracking
- `applications/pipeline.service.ts` (`applications.pipeline`, 5 min): Good/Strong matches → tailor → prepare, ≤8 prepared waiting. See [[decisions/0016-auto-pipeline]]. Also kicked by finished tailoring; a prepare kicks `applications.auto-submit`, and so does each submission result (ADR 0019).
- `GET /activity` → `web/app/activity-panel.tsx` (Dashboard, Automation): live status, polled 5 s.
- `AutomationService` (`automation/`): global pause via `offWork`/`work`, auto-submit toggle, run history from `pgboss.job`. See [[decisions/0010-pause-tracking-notifications]].
- `notifications/notify.ts`: `notify()` + `appEvent()` helpers, called inside the transaction that changes state.
- Web: `/applications` (history + filters), `/automation` (pause, toggle, runs, retry), `/notifications`; nav unread badge.

## Hardening (Phase 10)
- Supported forms: `forms/ats.ts` (Greenhouse board API, Ashby GraphQL `forms/ashby-form.ts`). Filler: `apps/extension/fill.js`. See [[decisions/0011-ashby-forms-hardening]].
- `account/`: export + delete. `logging.ts`: shared redaction.
- Backups: `scripts/backup.sh` → `~/AutoApply-backups` daily via launchd (`pnpm backup:install`), `pnpm restore <dir>`.

## Where invariants live
All in `apps/api` / `apps/worker` code with tests — never in UI or external tools. See [[knowledge/Invariants]].

## Chrome extension ([[decisions/0014-chrome-extension-submitter]])
- `apps/extension`: `sw.js` (poll/claim/watch/report), `fill.js` (Greenhouse + Ashby filler, answer capture), `jobs.js` (LinkedIn/Indeed scrape on click), popup + options (API URL, token).
- API: `extension/extension.controller.ts` → `SubmitService.claimNext/report`, `ApplicationsService.captureAnswers`, `JobsService.importFromExtension`. Auth: bearer session token (`POST /auth/extension-token`).
- Tests: `pnpm --filter @autoapply/extension test` (Playwright loads saved forms, injects the scripts).
