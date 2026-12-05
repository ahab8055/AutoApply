# AutoApply

[![CI](https://github.com/ahab8055/AutoApply/actions/workflows/ci.yml/badge.svg)](https://github.com/ahab8055/AutoApply/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

Open-source, self-hosted job search + auto-apply platform. It finds jobs (Greenhouse, Lever, Ashby boards, HN "Who is hiring?", plus LinkedIn/Indeed/CareerHound/YC via a Chrome extension), scores them against your profile with an LLM, tailors your resume per job (never inventing facts), fills application forms, and submits from your own browser — with a review queue for anything it isn't sure about and a hard daily cap.

**Stack:** NestJS · Next.js · Postgres (Drizzle) · pg-boss · Chrome extension (MV3) · LLMs via Gemini / Groq / local Ollama (free tiers work).

Design docs live in `docs/` (an Obsidian vault): product spec `docs/product/PRD.md`, architecture `docs/architecture/Overview.md`, every design decision as an ADR in `docs/decisions/`. Start at `docs/Home.md`.

## Layout
```
apps/api      NestJS API (auth, business rules, migrations on boot)
apps/web      Next.js dashboard (proxies /api/* to the API)
apps/extension  Chrome extension: imports jobs, fills + submits forms in your browser
packages/shared  zod schemas, queue names, shared types
```

## Quick start
Needs Node 22+, pnpm, Chrome, and Docker (or a local Postgres). **Full step-by-step guide: [SETUP.md](SETUP.md)** (LLM keys, Chrome extension, first run, troubleshooting).
```sh
cp .env.example .env          # set POSTGRES_PASSWORD and the same password in DATABASE_URL; add an LLM key
pnpm install
pnpm db:up                    # Postgres in Docker on :5433 (no Docker: see SETUP.md)
pnpm user:create you@example.com   # prompts for password (min 12 chars)
pnpm dev                      # api :3001, web :3000
```
Open http://localhost:4560, sign in, then follow [SETUP.md](SETUP.md) from step 8 (resume, profile, sources, extension).

## Schema changes
Edit `apps/api/src/db/schema.ts`, then `pnpm db:generate`. Migrations apply when the API boots.

## Tests
`pnpm test`

## Responsible use
AutoApply acts on your behalf on third-party sites. You are responsible for complying with each job board's and employer's terms of service. Defaults are deliberately conservative: max 15 applications/day, no guessed answers (unknowns go to the review queue), no fabricated resume content, auto-submit off until you enable it.

## Contributing
Contributions welcome — see [CONTRIBUTING.md](CONTRIBUTING.md). Security issues: [SECURITY.md](SECURITY.md).

## License
[MIT](LICENSE)
