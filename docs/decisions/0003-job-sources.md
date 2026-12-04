---
type: decision
status: accepted
date: 2026-11-24
---
# Job sources: public board APIs + paste-only manual import

## Context
Phase 2 needs ToS-safe discovery (Invariant 7). LinkedIn / Wellfound forbid scraping

## Options
- A — scrape listing sites
- B — Greenhouse + Lever public board APIs for discovery; everything else = user pastes the posting, LLM extracts fields
- C — B plus generic fetch of any URL

## Decision
B. Greenhouse Job Board API (`boards-api.greenhouse.io/v1/boards/{token}/jobs?content=true`) and Lever Postings API (`api.lever.co/v0/postings/{company}?mode=json`) are public, unauthenticated and documented for embedding job boards. A pasted Greenhouse/Lever job URL is fetched via the same API (no LLM). Any other URL is **never fetched** — description must be pasted.

## Consequences
- Board APIs give no skills/experience/seniority → empty; Phase 3 matcher reads the description.
- Lever has no company name → `company` = board slug.
- One pg-boss job per source (`jobs.discover`), errors caught and stored on `job_sources` → one source failing never blocks another (Invariant 9). Schedule: `jobs.discover-all` every 6 h.
- Runs in the API process (no browser).
