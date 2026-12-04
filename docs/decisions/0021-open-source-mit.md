---
type: decision
status: accepted
date: 2026-12-04
supersedes:
---
# Open source under MIT, vault included

## Context
Want anyone to read the code and collaborate on GitHub.

## Options
- MIT — most permissive, simplest for contributors.
- AGPL-3.0 — forces hosted forks to publish changes.
- Apache-2.0 — permissive + patent grant, more boilerplate.

## Decision
MIT, public repo `ahab8055/AutoApply`. Whole `docs/` vault + `CLAUDE.md` published: ADRs/PRD explain the why to contributors. Third-party `.claude/skills/` gitignored (own licenses). CI (`.github/workflows/ci.yml`) runs typecheck + tests; DB tests skip without `DATABASE_URL`.

## Consequences
Anyone may fork, incl. closed/commercial use. Never commit `.env`, `storage/`, real resumes — public history is permanent. Contributor guide: `CONTRIBUTING.md`; vulns via private reporting (`SECURITY.md`).
