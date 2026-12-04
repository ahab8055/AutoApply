---
type: decision
status: accepted
date: 2026-11-20
supersedes:
---
# 0001 — Tech stack

## Context
Need stack for single-user, local-first job automation (see [[PRD]], [[knowledge/Invariants]]). User proposed stack below; this ADR validates it against PRD requirements.

## Proposed stack + verdict

| Layer | Choice | Verdict | Notes |
|---|---|---|---|
| Frontend | Next.js + TS | ✅ Keep | Dashboard only. No business logic in API routes/server actions — NestJS owns it. |
| Backend | NestJS | ✅ Keep | Modules map cleanly to PRD modules. Guards/interceptors for auth + log redaction. |
| Database | PostgreSQL | ✅ Keep | Unique indexes = dedupe; transactions/row locks = daily-limit reservation (§5.11). |
| Orchestration | n8n CE | ⚠️ Restrict or defer | See *Risk 1*. |
| Browser automation | Playwright | ✅ Keep | Right tool. Needs headed mode for CAPTCHA/auth handoff — see *Risk 3*. |
| AI | Gemini / OpenAI | ✅ Keep, pick one for MVP | Both support JSON-schema structured output. Hide behind one `LlmService` interface. |
| Doc generation | DOCX + PDF tools | ✅ Pin libs | `docx` (generate), `mammoth` (parse DOCX), `unpdf`/`pdf-parse` (parse PDF). PDF output via Playwright `page.pdf()` from HTML template — reuses existing dep, avoids LibreOffice image. |
| File storage | Local disk | ✅ Keep | Docker volume; DB stores path + hash. Small `StorageService` so S3 swap is one file. |
| Queue | Postgres-backed | ✅ Use **pg-boss** | Retries, cron schedules, singleton jobs. Cron can replace most n8n use. |
| Deployment | Docker Compose | ✅ Keep, with caveat | Run locally (residential IP, fewer blocks). Browser worker caveat — *Risk 3*. |

## Gaps (not in proposal, needed)
- **ORM/migrations:** Prisma (best NestJS docs) or Drizzle. Pick one.
- **Monorepo:** pnpm workspaces — `apps/web`, `apps/api`, `apps/worker`, `packages/shared` (zod schemas + types shared FE/BE).
- **Validation:** zod at every trust boundary (LLM output, imports, form data).
- **Auth:** single user — NestJS session/JWT with hashed password. No OAuth needed for MVP.
- **Secrets at rest:** AES-256-GCM with key from env (`node:crypto`). Better: don't store site passwords at all — use Playwright persistent browser profile the user logs into manually.
- **Logging:** pino with `redact` for cookies/tokens/PII (§8.1).
- **Tests:** Vitest/Jest for logic; Playwright against saved HTML fixtures of ATS forms.

## Risks

**Risk 1 — n8n duplicates the backend.** n8n + pg-boss + NestJS = three places workflow logic can live. Invariants (daily limit, dedupe, verified success) must be enforced in one place, in code with tests. n8n is fair-code (Sustainable Use License) — fine for personal use, not OSI open source.
→ **Recommend:** MVP without n8n; pg-boss cron covers scheduling. If kept, n8n may only *trigger* NestJS endpoints and send notifications — never decide or submit.

**Risk 2 — Source ToS (blocker for PRD §4 as written).** LinkedIn User Agreement prohibits bots/automated access; automating it risks account ban and violates PRD invariant #7. Wellfound and Career Hound terms unverified.
→ **Recommend:** LinkedIn/Wellfound = *manual import* (paste URL / job text). Automate *applying* on employer ATS pages (Greenhouse, Lever, Ashby) where the job links out; Greenhouse/Lever also have public job-board APIs for discovery. Verify each source's ToS before building its adapter.

**Risk 3 — Headed browser in Docker.** PRD §5.10 says stop and hand to user on CAPTCHA/auth challenge. User must see the browser. In a container that needs Xvfb + noVNC.
→ **Recommend:** run `apps/worker` (Playwright) natively on host Mac; keep Postgres (+ optional n8n) in Compose. Or add noVNC container later.

**Risk 4 — Resume fabrication.** LLM tailoring can invent facts (§5.3).
→ Tailor by *selecting and rephrasing* items from a structured master-resume JSON; validator rejects any skill/employer/date/metric not present in source.

## Decision
User delegated final calls (2026-11-20). Accepted stack:

| Layer | Choice | Why changed / kept |
|---|---|---|
| Runtime | Node 22 LTS, TypeScript 7, pnpm workspaces | One language for web/api/worker; shared zod types. |
| Frontend | Next.js (App Router) + TS | Kept. Dashboard only; calls NestJS API. |
| Backend | NestJS, built with plain `tsc` (no Nest CLI) | Kept. Owns all business rules. Nest CLI needs TS compiler API, absent in TS 7. |
| Database | PostgreSQL | Kept. |
| ORM | **Drizzle** + drizzle-kit migrations | Daily-limit reservation needs `SELECT … FOR UPDATE` + explicit transactions; Drizzle supports natively, Prisma needs raw SQL. Lighter, SQL-close. |
| Queue + scheduling | **pg-boss** | Replaces n8n for MVP: retries, cron, singleton jobs, all in Postgres. |
| Orchestration | ~~n8n~~ **dropped for MVP** | Avoids second source of workflow logic (*Risk 1*). Revisit post-MVP for notifications only. |
| Browser automation | Playwright, **worker runs on host** | Headed browser for CAPTCHA/auth handoff; persistent profile = no stored site passwords. |
| AI | **Vercel AI SDK** (`ai` + `@ai-sdk/openai`, `@ai-sdk/google`) — default **OpenAI**, Gemini via env | `generateText` + `Output.object({ schema })` (v7; `generateObject` deprecated) gives validated structured output on both providers; switching = env var. OpenAI default for strict schema adherence. Model id in env, never hardcoded. |
| Doc parse | `unpdf` (PDF), `mammoth` (DOCX) | |
| Doc generate | `docx` (DOCX); HTML template → Playwright `page.pdf()` (PDF) | Reuses Playwright; no LibreOffice. |
| Storage | Local disk volume behind `StorageService` | Path + sha256 in DB. |
| Auth | Single user: argon2 password hash + httpOnly session cookie | No OAuth for MVP. |
| Secrets | Env file (not committed) + AES-256-GCM (`node:crypto`) for anything stored | Prefer storing none. |
| Validation | zod at all trust boundaries | LLM output, imports, form data, API input. |
| Logging | pino with `redact` | Cookies, tokens, PII (§8.1). |
| Tests | `node:test` via `tsx --test` (logic), Playwright against saved ATS HTML fixtures | Vitest dropped in Phase 0: zero deps vs vite+rolldown native binaries. |
| Deployment | Docker Compose: Postgres (host port **5433**) + api + web; worker native on host | 5432 taken by a system Postgres on dev Mac. |

**Sources:** LinkedIn + Wellfound = manual import only (URL/paste). Career Hound = manual import until ToS verified. Automated discovery: Greenhouse + Lever public job-board APIs. Automated apply: employer ATS pages (Greenhouse first, then Lever, Ashby).

## Consequences
- One language, one DB as single source of truth (data + queue + schedules).
- PRD §4 sources narrowed for automation — PRD intent kept via manual import; ToS compliance (invariant #7) preserved.
- Worker not containerized → setup doc must cover host Playwright install.
- n8n re-add later = new ADR superseding the n8n row.
