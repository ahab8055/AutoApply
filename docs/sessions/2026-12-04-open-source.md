---
type: session
date: 2026-12-04
---
# Open-source release

**Did:** git init; MIT LICENSE; public README intro, Responsible use, Contributing; CONTRIBUTING.md, SECURITY.md; GitHub Actions CI; pushed public to github.com/ahab8055/AutoApply.

**Decided:** [[decisions/0021-open-source-mit]]

**Learned:** DB tests load repo `.env` (`process.loadEnvFile`) → locally they run (and cancel if Postgres down) even with `DATABASE_URL` unset in shell; in CI no `.env` → skip.

**Next:** watch for issues/PRs; add CoC / issue templates if contributors appear.
