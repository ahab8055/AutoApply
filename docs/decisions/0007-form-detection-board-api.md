---
type: decision
status: accepted
date: 2026-11-24
supersedes:
---
# Form detection: Greenhouse Job Board API, deterministic mapping

## Context
PRD §5.8: detect every application field (type, required, label), map to profile/saved answers with confidence, assign a state. Project Plan said "Playwright inspects form". Invariant 4 + PRD "similar wording ≠ same answer" forbid guessing.

## Options
- A — Playwright loads the apply page, scrapes the DOM. Brittle (React board, custom domains), needs a browser in the loop for read-only work.
- B — Public Job Board API `GET /v1/boards/{token}/jobs/{id}?questions=true`. ✅ Returns `questions`, `location_questions`, `compliance` (EEOC), `demographic_questions` with field `name`, type, required, options. Documented, ToS-safe, HTTP only.
- Mapping: LLM vs rules. Rules ✅ — no quota use, predictable, testable.

## Decision
B, in the API (`forms/greenhouse-form.ts`). Field `name` = form input id → Phase 8 Playwright fills by name. Mapping (`forms/map-fields.ts`): hidden → unsupported; sensitive (compliance/demographic group, sensitive QuestionKey, or sensitive saved answer) → required: review / optional: missing (left blank), never auto; standard + link + current job fields from profile (unverified section → review); saved answer only on **exact normalized question text** (verified + fits options → fillable, else review); regex-guessed QuestionKey only *suggests* (review). No table: `GET /jobs/:id/form` fetches + maps live (dry run).

## Consequences
- Most custom questions start `missing` until the user saves answers with the exact wording → Phase 7 review queue is where answers get saved.
- Greenhouse jobs on custom domains (`?gh_jid=` only, no greenhouse.io URL) → 422 unsupported.
- Phase 8 must still check the live DOM matches the API field list before filling.
- Country/select fields aren't mapped from profile (only saved answers).
