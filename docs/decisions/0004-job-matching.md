---
type: decision
status: accepted
date: 2026-11-24
supersedes:
---
# Job matching: LLM per criterion, math in code

## Context
PRD §5.5: every job needs a weighted score (30/25/20/10/10/5) plus a class and an explanation. On Groq's free tier every model caps at 8k tokens/min, 1k requests/day and **200k tokens/day** (rolling), so ~65 jobs/day per model. `llama-3.1-8b-instant` isn't available on this account.

## Options
- A — LLM returns the total score
- B — LLM scores each criterion (0–100 + reason); code computes the weighted total and the class
- C — deterministic prefilter, LLM for the rest (rejected: breaks "every job evaluated")

## Decision
B. The arithmetic stays deterministic and testable (`match/score.ts`). `MATCH_MODEL` is a comma list, rotated on 429 (default `gpt-oss-20b, qwen3.8-27b, gpt-oss-120b`; 120b last because resume extraction shares its quota). A 429'd model is skipped until its retry-after (`llm/rate-limit.ts`). When all models are capped for over 60 s, the job stays `pending` with "Waiting for LLM quota" and the hourly sweep retries it. Description cut to 6k chars, one job at a time (`localConcurrency 1`, stately queue, `singletonKey` = job id). `input_hash` = job + profile (model not hashed, so rotation doesn't force a rescore), so an unchanged job is never rescored (the 6 h discovery costs no LLM calls). The `personal` and `links` sections are never sent.

## Consequences
About 130–190 jobs/day free, ~2/min. Scores from different models may differ slightly. A profile change takes effect after "Rescore all" or the job being re-discovered. Prompt or model changes don't change the hash: clear `job_matches` to force a rescore. A paid provider (e.g. Gemini) can go first in the rotation later.
