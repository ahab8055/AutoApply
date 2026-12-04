---
type: session
date: 2026-11-25
---
# Chrome extension submitter + answer reuse

**Did:** `apps/extension` (MV3: sw/fill/jobs/popup/options) replaces the Playwright submit worker; API `/extension/{next,result,answers,jobs}`, bearer token auth; `saved_answers.aliases` + `llm/match-questions.ts`; sensitive answers fill after one confirmation; `/automation` connect button, `/answers` aliases. Fixture tests moved to the extension.

- Follow-ups: LinkedIn moved to `/jobs/search-results/` with hashed classes → scraper keys on `componentkey="job-card-component-ref-<id>"`. Tailored resume submitted as PDF (`render-pdf.ts`, user request) instead of DOCX.

- Tailored PDF template = master resume look (navy headings + rules, grouped skills, right-aligned dates, project links). Extension opens jobs in a pinned background tab, closes it on verified; hidden tabs type in 3 chunks (Chrome throttles timers to 1/s).

**Decided:** [[decisions/0014-chrome-extension-submitter]], [[decisions/0015-answer-reuse]].

**Learned:** see [[knowledge/Gotchas]] (Ashby spam flag, MV3 SW sleep, Nest body limit).

**Next:** migrate DB, load extension, real submission; check LinkedIn/Indeed selectors on live pages.
