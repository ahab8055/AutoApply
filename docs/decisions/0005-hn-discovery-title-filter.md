---
type: decision
status: accepted
date: 2026-11-24
supersedes:
---
# Source discovery from HN "Who is hiring?" + title filter

## Context
Finding board tokens by hand is slow. Scraping LinkedIn/Indeed/Google breaks ToS (Invariant 7). Free Groq matching handles ~130–190 jobs/day ([[decisions/0004-job-matching]]), but big boards list hundreds of mostly irrelevant roles.

## Options
- A — scrape job sites / search results (rejected: ToS, bans)
- B — read HN's monthly "Who is hiring?" via the official HN Algolia API, extract board links → sources
- C — LLM-extract every HN comment as a job (rejected: one LLM call per comment)

## Decision
B, plus an **Ashby** adapter: in the last 3 threads there were 54 Ashby vs 16 Greenhouse vs 8 Lever boards. Only the regex-captured token is used and it must pass `jobSourceInputSchema`; comment text is never followed or fetched. Monthly cron (3rd, `months: 1`) plus a "Discover from HN" button (last 3 threads). Sources get `origin = 'hn'`.
**Title filter:** board jobs are imported only if the title contains one of Profile → Preferences → titles (whole-word, case/punctuation-insensitive, "full stack" ↔ "fullstack"). No titles = import all. Manual imports are never filtered. `last_kept` shows the count.

## Consequences
Hands-off discovery of ~80 companies per quarter. Dead or typo'd tokens show as failed sources (no auto-removal yet). The filter is phrase-based: "Software Engineer" won't keep "SWE" or "Developer"; the user adds variants. Jobs imported before titles were set stay.
