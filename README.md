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
apps/worker   pg-boss worker; runs on host for headed Playwright
apps/extension  Chrome extension: imports jobs, fills + submits forms in your browser
packages/shared  zod schemas, queue names, shared types
```

## Setup (Node 22+, pnpm; Docker optional)
```sh
cp .env.example .env          # set POSTGRES_PASSWORD and matching DATABASE_URL
pnpm install
pnpm db:up                    # Postgres in Docker
pnpm user:create you@example.com   # prompts for password (min 12 chars)
pnpm dev                      # api :3001, web :3000, worker
```
Open http://localhost:3000, sign in, click **Run test job**.

Without Docker (Postgres installed locally, e.g. `brew install postgresql@17 && brew services start postgresql@17`):
```sh
cp .env.example .env          # DATABASE_URL port → 5432 (local Postgres default)
pnpm install
pnpm db:setup                 # creates the role + database from DATABASE_URL (idempotent)
pnpm user:create you@example.com
pnpm dev                      # hot reload; or `pnpm start` = build + run api, web, worker
```
`db:setup` connects as your OS user (Homebrew default superuser); set `PGADMIN_URL=postgres://postgres:pw@localhost:5432/postgres` if yours differs. Local LLM: run Ollama on the host, default `OLLAMA_URL` is localhost.

Full Docker (db + api + web; worker still on host):
```sh
docker compose up -d --build
pnpm --filter @autoapply/worker dev
```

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
