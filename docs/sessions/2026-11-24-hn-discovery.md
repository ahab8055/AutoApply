---
type: session
date: 2026-11-24
---
# HN discovery + Ashby + title filter

**Did:** Ashby adapter (+ fixture/test, `matchUrl` for paste import); `jobs/title-filter.ts` (Preferences → titles, whole-word, "full stack" ↔ "fullstack"); `jobs/hn.ts` (HN Algolia API → board tokens, schema-validated); `jobs.hn-discover` queue (monthly cron on the 3rd + `POST /job-sources/discover-hn`); `job_sources.origin` + `last_kept` (migration 0004); Jobs page: "Discover from HN", "from HN" badge, kept count, filter hint. Decision: [[decisions/0005-hn-discovery-title-filter]].

**Verified (throwaway user, titles only, empty skills → no LLM quota used):** discovery over 3 threads → 78 boards (52+2 Ashby, 16 Greenhouse, 8 Lever) added and run; 2,524 jobs listed → **358 kept** by title filter (14%), sampled titles all relevant; 2 dead Ashby tokens → failed sources, others unaffected; 10 cross-source dupes linked; matching marked "Profile empty" without LLM calls. 27/27 unit tests. Test user deleted.

**Real run:** user clicked "Discover from HN" before setting titles → 2,516 jobs imported unfiltered. Titles then saved as one comma string → filter now splits commas. With user approval, deleted 2,161 non-matching board jobs + their queued scores; 358 kept, matching running (e.g. AI Engineer @ mastra 85).

**Not verified:** monthly cron firing; browser click-through of the new buttons.

**Next:** user sets Preferences → titles, clicks "Discover from HN". ~350 jobs ≈ 2–3 days of free Groq matching. Then Phase 4.
