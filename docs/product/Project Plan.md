---
type: plan
status: draft
updated: 2026-11-24
---
# Project Plan

Stack: [[decisions/0001-tech-stack]]. Rules: [[knowledge/Invariants]]. Each phase ends with a demo-able exit criterion. Build vertical slices; one ATS (Greenhouse) end-to-end before adding more.

## Phase 0 — Foundations ✅ 2026-11-21
- pnpm monorepo: `apps/web`, `apps/api`, `apps/worker`, `packages/shared`
- Docker Compose: Postgres + api + web; worker native on host
- NestJS + Drizzle + migrations; Next.js shell; single-user auth; pino redaction; pg-boss wired
- **Exit:** log in, see empty dashboard, a test job runs through pg-boss.

## Phase 1 — Profile, resume, saved answers (PRD §5.2, §5.3, §5.7) ✅ 2026-11-22
- Profile CRUD + employment preferences
- Master resume upload (PDF/DOCX) → parse → LLM extract to structured JSON → user confirms
- Saved answers CRUD, flagged `verified` / `sensitive`
- **Exit:** master resume stored immutable + versioned; structured profile visible.

## Phase 2 — Job ingestion (§4, §5.4) ✅ 2026-11-24
- `SourceAdapter` interface; normalized job schema in `packages/shared`
- Manual import (LinkedIn, Wellfound, Career Hound, any URL): URL or pasted text → extract → normalize
- Greenhouse/Lever public board adapters (ToS-safe discovery)
- Dedupe (unique key: source + external id, plus fuzzy company+title+location)
- **Exit:** import 20 jobs from 2 sources, no duplicates, original URLs kept, one failing source doesn't stop others.

## Phase 3 — AI matching (§5.5) ✅ 2026-11-24
- `LlmService` on Vercel AI SDK `generateObject` + zod; provider/model from env
- Score + per-criterion explanation + classification; runs as pg-boss job
- **Exit:** every imported job gets score + explanation in background.

## Phase 4 — Dashboard (§5.6, §7) ✅ 2026-11-24
- Job list, filters, match details, actions (shortlist/skip), stats
- **Exit:** user triages jobs from UI.

## Phase 5 — Resume tailoring (§5.3) ✅ 2026-11-24
- Select + rephrase from structured master JSON
- Fact validator (no new skills/employers/dates/metrics) — hard fail
- Render HTML → PDF (Playwright) and DOCX (`docx`); link to job
- **Exit:** tailored resume for shortlisted job, validator passes, download works.

## Phase 6 — Form detection (§5.8) — Greenhouse first ✅ 2026-11-24
- Greenhouse Job Board API `questions=true` → field list (type, required, label) — not Playwright, see [[decisions/0007-form-detection-board-api]]
- Map to profile/saved answers with confidence; assign field state
- Tests against saved HTML fixtures
- **Exit:** detect + map all fields on 5 real Greenhouse forms, dry run (no submit).

## Phase 7 — Review queue (§5.9) ✅ 2026-11-24
- Items for missing/ambiguous/sensitive/low-confidence fields
- Answer → optionally save as reusable → resume application
- **Exit:** application blocked on missing field, user answers, it continues.

## Phase 8 — Auto apply (§5.10, §5.11) — highest risk ✅ code 2026-11-25 (real submission pending)
- Slot reservation in a DB transaction before submit; release on pre-submit failure
- Duplicate check; fill; upload resume; submit; verify confirmation page/email
- CAPTCHA/auth challenge → pause + hand to user (headed browser)
- No blind retry of uncertain submissions
- **Exit:** real submission on 1 ATS, verified, counted; 16th attempt same day refused; concurrent workers can't exceed 15 (test).

## Phase 9 — Tracking, notifications, monitoring (§5.12–5.14) ✅ 2026-11-25
- Application history + statuses; notification events; run history; global pause switch
- **Exit:** pause stops all workers within one job cycle.

## Phase 10 — Hardening (§8) ✅ code 2026-11-25 (Lever deferred; see [[product/Acceptance]])
- Data export + delete; secrets audit; log redaction test; backups of volume + DB
- Add Lever/Ashby form support
- **Exit:** PRD §12 acceptance criteria pass.

## Stack
Accepted — see *Decision* in [[decisions/0001-tech-stack]].
