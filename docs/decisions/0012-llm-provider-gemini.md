---
type: decision
status: accepted
date: 2026-11-25
supersedes: "[[decisions/0002-llm-provider-groq]] (default provider)"
---
# LLM provider: Gemini (Groq kept as fallback)

## Context
User now has a Gemini API key (2026-11-25) and asked to move off Groq. Groq free caps (~65 matches/day per model) forced the 3-model rotation ([[decisions/0004-job-matching]]).

## Options
- A — Replace Groq with Gemini everywhere, delete `@ai-sdk/groq`.
- B — Provider chosen by model id: `gemini-*` → `@ai-sdk/google`, rest → Groq. Gemini first in `MATCH_MODEL`, Groq ids after it.

## Decision
B. One `if` in `llm/model.ts`; rotation (`llm/rotate.ts`) unchanged, so a Gemini 429 falls through to Groq instead of stalling matching/tailoring. Key env: `GEMINI_API_KEY` (copied to `GOOGLE_GENERATIVE_AI_API_KEY`, the name the SDK reads). `LLM_MODEL` (resume/job extraction) = a Gemini id.

Models (user: cheapest first, upgrade later): `LLM_MODEL=gemini-3.1-flash-lite`, `MATCH_MODEL=gemini-3.1-flash-lite,gemini-3.5-flash-lite,<Groq ids>`. Rotation also skips a model on **503** (Gemini "high demand"), logged as `LlmRotate` warn.

## Consequences
- Removing Groq later = delete its ids from `.env` + key; code path stays harmless.
- Gemini paid tier bills per token — watch usage in AI Studio. PII rule unchanged (`pickProfile`).
- compose now passes `MATCH_MODEL` + `GEMINI_API_KEY` (before, `MATCH_MODEL` never reached the container: it ran on the code default). Empty `MATCH_MODEL` → Groq default.
