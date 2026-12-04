# Contributing

Thanks for helping! Issues, bug reports, and PRs are all welcome.

## Getting started
1. Fork, clone, and follow **Setup** in [README.md](README.md).
2. Read `docs/Home.md` and `docs/knowledge/Invariants.md` — the hard rules (daily cap, no fabricated resume data, no guessed answers, no double-submits) must never break.

## Making a change
- `main` is protected: no direct pushes. Branch from `main`, open a PR; it merges only when the `check` CI job passes and review threads are resolved. Keep PRs focused on one thing.
- Before opening a PR: `pnpm typecheck && pnpm test` (DB tests need Postgres: `pnpm db:up`; CI runs them against a Postgres service).
- Schema change: edit `apps/api/src/db/schema.ts`, run `pnpm db:generate`, commit the migration.
- Non-trivial technical choice: add an ADR in `docs/decisions/NNNN-title.md` (template `docs/templates/ADR.md`) and a row in `docs/decisions/_Decisions Index.md`.
- Never commit `.env`, API keys, real resumes, or personal data. Test fixtures must be fake or public.

## Reporting bugs / ideas
Open an issue with steps to reproduce (or the use case for a feature). For security issues, see [SECURITY.md](SECURITY.md) instead.
