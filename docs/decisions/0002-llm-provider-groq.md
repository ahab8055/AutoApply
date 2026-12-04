---
type: decision
status: superseded
date: 2026-11-24
supersedes: "[[decisions/0001-tech-stack]] (AI row: default provider)"
---
# LLM provider: Groq

## Context
User has a Groq key (`gsk_…`), no OpenAI key. Resume extraction blocked. (First tried xAI Grok — wrong vendor, key rejected.)

## Options
- A — keep OpenAI, wait for key
- B — swap to `@ai-sdk/groq` (same AI SDK `generateText` + `Output.object`)
- C — add provider switch env var

## Decision
B. One-line swap via AI SDK; no switch code until a second provider is needed. Env: `GROQ_API_KEY`, `LLM_MODEL=openai/gpt-oss-120b` (supports structured output on Groq).

## Consequences
`@ai-sdk/openai` removed. Adding a provider back = install it + `LLM_PROVIDER` switch in `apps/api/src/llm/extract-resume.ts`. Verified 2026-11-24: sample resume extracted correctly in ~5 s.
