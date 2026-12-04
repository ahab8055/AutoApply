---
type: decision
status: accepted
date: 2026-11-26
supersedes:
---
# Inline AutoApply button on LinkedIn, Indeed, CareerHound

## Context
Bulk "Send jobs on this page" ([[decisions/0014-chrome-extension-submitter]]) imports everything visible and leaves applying to the score gate. User wants to pick single jobs while browsing and have AutoApply apply to them.

## Options
- A — Popup only (as before).
- B — Content script puts a button next to each **external** Apply link; click = import + apply regardless of score.

## Decision
B. `inject.js` (content script with `jobs.js`) adds the button only beside company-site links: LinkedIn `a[aria-label="Apply on company website"]` (detail pane), Indeed `a[href*="/applystart"]`, CareerHound card "Apply". Easy Apply / Indeed Apply get no button. Click → `POST /extension/jobs {apply:true}` → job (canonical if duplicate) gets `triage='apply'` → `PipelineService` takes it ahead of scored jobs, without a match row, even when the backlog cap is full, and the API kicks one pipeline tick right away.

## Consequences
- Invariants unchanged: ≤15/day, review queue, no double submit enforced downstream.
- Only Greenhouse/Ashby apply URLs auto-apply; others import + score only (button says so).
- Indeed real URL needs a background-tab redirect follow (`resolveApply` in `sw.js`).
- Needs auto-submit on; otherwise the job waits.
