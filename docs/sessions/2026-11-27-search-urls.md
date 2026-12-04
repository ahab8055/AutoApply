---
type: session
date: 2026-11-27
---
# Extension "Search jobs" form

**Did:** popup "Search jobs" form → `search.js` builds LinkedIn/Indeed/CareerHound result URLs → one tab per chosen site. Saved locally, prefilled from profile preferences. Test `test/search.test.mjs`. CareerHound + Indeed params probed live.

**Decided:** [[decisions/0018-extension-search-urls]]

**Learned:** param codes in [[knowledge/Gotchas]].

**Next:** reload extension, run a search, confirm LinkedIn filter pills match (LinkedIn not checked live).
