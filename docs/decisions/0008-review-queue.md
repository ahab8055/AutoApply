---
type: decision
status: accepted
date: 2026-11-24
supersedes:
---
# Review queue: one application per job, field-level review items

## Context
PRD §5.9: ask the user only when needed, show question + suggestion + why, save answers for reuse, resume the application. Invariant 2 (no duplicates), 4 (no guessing). Phase 6 mapping was live-only.

## Options
- A — Review items as free-floating questions (dedupe across jobs by wording). Breaks "similar wording ≠ same answer" and loses per-job context.
- B — `applications` (unique per job) + `review_items` (unique per application+field). ✅

## Decision
B. `POST /jobs/:id/apply` detects the form, upserts the application (snapshot `fields`), syncs items via `planReview`: trigger = mapped `review`, or required `missing`/`unsupported` (not hidden). Answered/dismissed items survive re-prepare while label/type/required/options are unchanged (user decision beats mapping); changed question → item recreated; pending items no longer needed → deleted. Status `ready` iff no pending/in_progress item and every required non-hidden field has a final value (`finalValues`: fillable mapping, overridden by answers, dismissed = blank). Dismiss only optional fields. "Save for reuse" upserts a saved answer by **exact label**, verified, sensitive forced for compliance/demographic/sensitive keys; select answers stored as option label text (option lists exceed the select type's 100 cap; `fitAnswer` matches labels). Multiselect answers not reusable.

## Consequences
- Sensitive saved answers still come back as review every time (by design, ADR 0007) — but prefilled.
- `ready` doesn't submit; Phase 8 must refuse re-prepare/answer once an application is submitting/submitted.
- Required `unknown`/file fields can't be answered in the queue → application stays `needs_review` until profile/resume fixes it and the user re-prepares.
