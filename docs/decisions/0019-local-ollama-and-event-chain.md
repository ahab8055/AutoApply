---
type: decision
status: accepted
date: 2026-11-30
supersedes:
---
# Local Ollama provider + event-driven apply chain

## Context
User wanted a local Qwen so LLM calls never wait on quota, and picked → submitted in ≤5 min (was ~10+). Most of the wait came from cron gaps, not the LLM: tailor started on a `*/5` pipeline tick, prepare waited for the next tick, auto-submit ran on `*/10`.

## Options
- A — Local model only. No quota waits, but the cron gaps stay.
- B — A + chain the steps through queue kicks.

## Decision
B.
- `ollama/<name>` model ids → Ollama's OpenAI-compatible `/v1` via `@ai-sdk/openai` `.chat()` (`llm/model.ts`). `OLLAMA_URL` defaults to localhost (dev) and `host.docker.internal` (compose). Where it sits in the order is set by the `.env` order of `MATCH_MODEL` / `LLM_MODEL`.
- Rotation: an unreachable model (APICallError with no status, e.g. Ollama stopped) is parked 60 s → next model. Local calls get a 300 s timeout (cloud: 90 s).
- Chain: tailor `run()` finishes → `boss.send(applications.pipeline)`; a pipeline tick that prepared something → `boss.send(applications.auto-submit)`; `onResult` → `boss.send(applications.auto-submit)`. The crons stay as a safety net. Kicks go through `automation.work`, so pause/auto-submit-off still gate them (Invariant 8). The daily cap and the one-at-a-time check are unchanged.

## Consequences
- End to end ≈ LLM time + ≤30 s extension poll + 1–3 min human-paced fill. Fill pacing is deliberately unchanged (ADR 0014).
- On an M1 16GB, Qwen 8B is slower per call than Gemini flash-lite (~1–2 min per tailor call). Best placed as a quota-free fallback after Gemini.
- Small local models may fail the fabrication validator more often → tailor `failed` → submit falls back to the master resume.
