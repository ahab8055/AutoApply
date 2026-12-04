---
type: decision
status: accepted
date: 2026-11-25
supersedes:
---
# Auto pipeline: match → tailor → prepare → auto-submit

## Context
User (2026-11-25): jobs aren't picked up for submission; tailoring and submitting are manual clicks. 141 Good/Strong Greenhouse/Ashby matches had no application.

## Decision
`applications.pipeline` (every 5 min — user, 2026-11-26; `automation.work` → respects pause; runs only while the auto-submit toggle is on = "Full automation"). Candidates: match `strong`/`good`, source greenhouse/ashby, no application, not duplicate, not ignored; best score first. Per tick ≤2 actions: no tailored resume → `TailorService.request` (≤2 tailoring at once); tailored done/failed → `ApplicationsService.prepare` (failed tailor → master resume at submit). Stops while ≥8 applications are `ready`/`needs_review`. Errors → job skipped 24 h (in memory). Auto-submit (ADR 0010) then sends `ready` ones, 1 per 10 min, ≤15/day.

Live view: `GET /activity` (`applications/activity.controller.ts`) → `ActivityPanel` on Dashboard + Automation, polled every 5 s: extension heartbeat (last `/extension/next`), current work (submitting / tailoring / matching), countdown to next pipeline + auto-submit run, waiting counts, recent events (application events + in-memory pipeline log).

## Consequences
- LLM use grows (tailor + alias match per job) but bounded by the backlog.
- Heartbeat + pipeline log live in API memory: blank after an API restart until the next poll/run.
- Unanswerable questions still need /review once each (ADR 0015 reuse after).
