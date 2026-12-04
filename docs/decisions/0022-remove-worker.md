---
type: decision
status: accepted
date: 2026-12-04
supersedes:
---
# Remove apps/worker

## Context
`apps/worker` was the host-side Playwright submitter ([[decisions/0001-tech-stack]], [[decisions/0009-auto-apply]]). After [[decisions/0014-chrome-extension-submitter]] submissions run in the Chrome extension; every other queue runs inside the API. The worker only answered the Phase 0 `system.ping` smoke test, which nothing in the web app calls.

## Options
- A — keep it as an idle process for future host-only jobs.
- B — delete it with the ping routes and queue.

## Decision
B. Dead process, dead routes, extra thing to run. Re-add a worker if a job ever needs the host.

## Consequences
`pnpm dev`/`start` run api + web only. `POST /system/ping` gone; `GET /health` stays. Playwright remains only as an extension test devDependency.
