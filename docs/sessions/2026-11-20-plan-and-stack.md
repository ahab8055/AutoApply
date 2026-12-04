---
type: session
date: 2026-11-20
---
# Plan + stack validation

**Did:** Validated user's proposed stack against PRD → [[decisions/0001-tech-stack]]. Wrote 11-phase [[product/Project Plan]]. Updated [[architecture/Overview]].

**Decided:** Stack mostly kept. Proposed: pg-boss for queue, Playwright `page.pdf()` for PDF, worker on host.

**Learned:** LinkedIn ToS bans automation → conflicts with PRD invariant #7. n8n overlaps pg-boss.

**Then:** user delegated stack calls. Accepted ADR 0001: n8n dropped for MVP, Drizzle (row locks), Vercel AI SDK default OpenAI, LinkedIn/Wellfound manual import only.

**Next:** Phase 0.
