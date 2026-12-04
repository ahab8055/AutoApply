---
type: decision
status: accepted
date: 2026-11-25
supersedes: "[[decisions/0007-form-detection-board-api]] / [[decisions/0008-review-queue]] (sensitive + exact-wording rules)"
---
# Answer once: sensitive reuse after confirmation, LLM-matched wordings

## Context
User (2026-11-25): don't ask the same answers again and again. Before: sensitive answers re-asked on every application; reuse only on exact wording.

## Options
- Similar wording: same detected topic auto-fills (cheap, wrong for "authorized in US" vs "in UK") / LLM judges equivalence ✅ / exact only.
- Sensitive: confirm once ✅ / every time.

## Decision
- Sensitive field + **verified** saved answer that fits the options → `fillable`. Unverified/none → review; voluntary unanswered → blank. Invariant 4 holds: the user confirmed that answer.
- `saved_answers.aliases text[]`. Match = normalized question or alias.
- `FormsService.detect`: unanswered text/select questions + saved *questions* (never answers) → `llm/match-questions.ts`; confidence ≥ 0.9 → label appended as alias (never asked to the LLM again), re-map. Error/timeout (45 s) → skip, user is asked.
- Handoff answers typed in the live form are saved (extension `answers`, `toSavedAnswer`).
- `/answers` lists aliases; × removes a wrong match.

## Consequences
- One LLM call per prepare while a form has unmatched questions.
- Wrong alias fills a wrong answer silently until removed → threshold 0.9, prompt says "different scope/country/unit = different".
