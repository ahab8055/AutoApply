---
type: decision
status: accepted
date: 2026-12-01
supersedes:
---
# YC jobs (ycombinator.com/jobs + workatastartup.com) as 4th extension site

## Context
User wants Y Combinator jobs alongside LinkedIn/Indeed/CareerHound ([[decisions/0014-chrome-extension-submitter]], [[decisions/0017-inline-import-button]], [[decisions/0018-extension-search-urls]]).

## Options
- A — Same extension model: scrape page user is on, inline button, search URL. One `source: 'yc'` for both hosts.
- B — Server-side fetch of YC listings. Rejected: Invariant 7.

## Decision
A. `jobs.js` `yc()`: ycombinator.com listing `li` cards + job page JSON-LD `JobPosting`; workatastartup.com card links `/jobs/<id>` + job page. Inline button sits beside YC's own "Apply" (no external link exists). Search opens `workatastartup.com/jobs?role=<eng|design|product|…>`, role guessed from keywords (YC's only filter).

## Consequences
- YC apply = YC login + message founder → jobs import + score only, never auto-submit (unless page shows external ATS link).
- Same job on both hosts has different ids → dedupe relies on company+title.
- Location, work mode, level, job type not applied to YC (site has no such filter).
