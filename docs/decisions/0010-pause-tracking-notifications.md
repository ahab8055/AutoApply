---
type: decision
status: accepted
date: 2026-11-25
supersedes:
---
# Pause, run history, notifications, tracking, auto-submit

## Context
PRD §5.12–5.14, §6 "user can pause all automation", Invariant 8. Exit: pause stops all workers within one job cycle. User (2026-11-25): auto-submit as opt-in toggle, default off.

## Options
- Pause by checking a flag inside every handler → job consumed while paused (lost) or failed/retried noise.
- Pause by not fetching: `boss.offWork` per queue, re-`work` on resume. ✅ Queued jobs wait; in-flight job finishes.
- Run history: own `automation_runs` table vs pg-boss's `pgboss.job` (already has state, timestamps, output, 14-day retention). pg-boss ✅ — zero writes, zero new code paths.

## Decision
`automation_state` row id=1 (`paused`, `auto_submit`). `AutomationService.work()` replaces `boss.work` for automation queues (discover*, hn, match*, tailor, extract, auto-submit); `PATCH /automation {paused}` → offWork all / re-work. Settlement queues (`application.result`, `applications.sweep`) stay on `boss.work`. `submit()` refuses while paused; host worker reads the flag per job (fail closed) → `needs_user`, slot released.
Auto-submit: `applications.auto-submit` cron 10 min, one oldest `ready` app per tick, skipped when any app is `submitting`.
Run history: `GET /automation/runs` raw SQL on `pgboss.job`, never selects `data` (submit payload = resume + PII). Retry only failed jobs, never `application.submit`. `runSource` now returns output so source failures show.
Notifications: `notifications` table via `notify(tx,…)` in the same transaction as the change; discovery failure only on ok→failed transition; strong match only on first strong.
Tracking: `application_events` timeline via `appEvent(tx,…)` next to every status write; manual statuses interview/rejected/withdrawn (`canSetManual`), `notes`; manual + submitted statuses are locked against re-prepare/answers.

## Consequences
- Depends on pg-boss internal table shape (v12). Upgrade → recheck `runs()`.
- Cron ticks pile up while paused and run on resume (all idempotent).
- Worker checks pause only at job start; a browser already open finishes.
