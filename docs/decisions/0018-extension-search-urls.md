---
type: decision
status: accepted
date: 2026-11-27
supersedes:
---
# Extension "Search jobs": saved filters → site search URLs

## Context
User picks jobs with the inline button ([[decisions/0017-inline-import-button]]) but had to set up searches by hand on each site. Wants one place for search params and one click to get filtered lists.

## Options
- A — Build site search URLs from a saved popup form, open one tab per site.
- B — Profile preferences only (no form).
- C — Crawl/scrape results server-side.

## Decision
A. Popup form (keywords, location, date posted, work mode, experience, job type, sites) saved in `chrome.storage.local.search`; first use prefilled from profile `preferences` via `GET /profile`. `search.js` maps it to each site's own URL params; popup opens the tabs. User then clicks AutoApply per job as before. C rejected: Invariant 7.

## Consequences
- Param codes are undocumented site internals; they drift → [[knowledge/Gotchas]].
- Indeed: one job type/level per URL, hybrid not sent. CareerHound: location needs internal geo id → not sent.
- No API change.
