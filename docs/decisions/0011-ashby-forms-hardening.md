---
type: decision
status: accepted
date: 2026-11-25
supersedes:
---
# Ashby forms, shared worker core, export/delete, backups

## Context
Phase 10: more ATS forms, PRD §8.1/§8.5 (security, export + deletion), backups. User (2026-11-25): Ashby only (33 good matches; Lever 2 + hCaptcha every time → deferred); backups = script + daily launchd.

## Decision
- **Ashby form source:** `POST jobs.ashbyhq.com/api/non-user-graphql?op=ApiJobPosting` — the call the hosted job page makes itself; read-only, unauthenticated, undocumented → parser fails closed. `applicationForm` + `surveyForms` (EEOC → `demographic`). System paths renamed to standard names (`full_name`, `email`, `resume`, `location`); Boolean → Yes/No select. Org name is case-insensitive.
- **`forms/ats.ts`** is the one place that says which jobs are supported (detection + submit + apply URL).
- **Worker:** `apply-common.ts` owns fill → handoff → submit → verify; each ATS is a small `FormAdapter` (`greenhouse.ts`, `ashby.ts`). Ashby DOM: `[data-field-path]` containers, yes/no buttons, `button.ashby-application-form-submit-button`.
- **Export/delete:** `GET /account/export` (all user tables + resume files base64, never password hash), `POST /account/delete` (password + no submission in flight; rows cascade, then files). `USER_TABLES` + a test that every `user_id` table is listed.
- **Logs:** `logging.ts` REDACT shared by pino-http and its test.
- **Submit payload retention** in `pgboss.job`: 1 h (was 7 days) — it holds resume + answers.
- **Backups:** `scripts/backup.sh` (`docker exec` pg_dump -Fc + tar of the storage volume via the api container, keep 14, mode 600) → `~/AutoApply-backups`. launchd runs a copy in `~/.autoapply/` because macOS blocks background access to `~/Documents`. `scripts/restore.sh` asks for confirmation, never automatic.

## Consequences
- Ashby can change the GraphQL shape any time → 422 on detection, nothing submitted.
- Backups are on the same disk as the data (no off-site copy).
- Lever still detect-less: its jobs have no Form link.
