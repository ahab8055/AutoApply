---
type: session
date: 2026-11-26
---
# Inline AutoApply button on job sites

**Did:** `inject.js` content script adds "AutoApply" next to external Apply links on LinkedIn, Indeed, CareerHound; scraper reads apply URLs + CareerHound cards; `triage='apply'` jobs skip score gate/backlog in pipeline. Selectors checked on live pages 2026-11-26.

Also: fill.js stops when orphaned by an extension reload; `/answers` Edit now scrolls to the form (it filled a form ~3000px off-screen, looked broken).

**Decided:** [[decisions/0017-inline-import-button]]

**Learned:** see [[knowledge/Gotchas]] (LinkedIn safety/go, Indeed applystart, CareerHound cards).

**Next:** reload extension, click button on a Greenhouse/Ashby job end-to-end. Indeed redirect resolve untested live.
