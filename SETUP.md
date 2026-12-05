# Setup guide

This guide takes you from a fresh clone to a working AutoApply, one step at a time. It takes about 15 minutes.

AutoApply has four parts:

| Part | What it does | Where it runs |
|---|---|---|
| `apps/api` | Backend (NestJS). Business rules, background jobs, database migrations | http://localhost:4561 |
| `apps/web` | Dashboard (Next.js). Where you use the app | http://localhost:4560 |
| Postgres | Stores everything, and runs the job queue (pg-boss) | Docker (port 5433) or locally (port 5432) |
| `apps/extension` | Chrome extension. Imports jobs from LinkedIn/Indeed/CareerHound/YC, and fills + submits applications in your own browser | Your Chrome |

You also need at least one **LLM** (free options below). It scores jobs, tailors your resume and matches form questions.

---

## 1. Install the prerequisites

| Tool | Version | Check | Install (macOS) |
|---|---|---|---|
| Node.js | 22 or newer | `node -v` | `brew install node@22` or [nodejs.org](https://nodejs.org) |
| pnpm | 11 (pinned in `package.json`) | `pnpm -v` | `corepack enable` (ships with Node) |
| Git | any | `git --version` | `xcode-select --install` |
| Google Chrome | any recent | — | [google.com/chrome](https://www.google.com/chrome/) |
| **One of:** Docker Desktop | any recent | `docker compose version` | [docker.com](https://www.docker.com/products/docker-desktop/) |
| **or:** Postgres | 17 recommended | `psql --version` | `brew install postgresql@17 && brew services start postgresql@17` |

Docker is the easiest way to get Postgres. If you don't want Docker, install Postgres locally instead (path B in step 4).

On Linux/Windows the steps are the same; install the tools with your package manager. The daily backup (step 11) is macOS-only.

## 2. Get the code

```sh
git clone https://github.com/ahab8055/AutoApply.git
cd AutoApply
pnpm install
```

`pnpm install` installs dependencies for every app in the monorepo.

## 3. Create your `.env` file

```sh
cp .env.example .env
```

Open `.env` in an editor and set:

1. **`POSTGRES_PASSWORD`**: choose a password.
2. **`DATABASE_URL`**: put the **same password** in place of `change-me`:
   ```
   DATABASE_URL=postgres://autoapply:YOUR_PASSWORD@localhost:5433/autoapply
   ```
   - Port `5433` = Postgres in Docker (path A).
   - Using local Postgres (path B)? Change the port to `5432`.

Leave the other values at their defaults for now. The LLM settings come in step 5.

> `.env` holds secrets. It is git-ignored; never commit it.

## 4. Start the database

Pick **one** path.

### Path A: Postgres in Docker (recommended)

Make sure Docker Desktop is running, then:

```sh
pnpm db:up
```

This starts only the `db` service from `compose.yaml`, on `127.0.0.1:5433`. Data persists in a Docker volume (`pgdata`) across restarts.

Check it: `docker compose ps` should show `db` as `healthy`.

### Path B: Postgres installed locally (no Docker)

```sh
pnpm db:setup
```

This reads `DATABASE_URL` from `.env` and creates the `autoapply` role and database. It is safe to run again.

It connects as your OS user, which is a superuser on Homebrew / Postgres.app installs. If your superuser is different, run:

```sh
PGADMIN_URL=postgres://postgres:yourpw@localhost:5432/postgres pnpm db:setup
```

You don't run migrations by hand. The API applies them every time it starts.

## 5. Configure an LLM

The model id you pick decides the provider:

| Model id looks like | Provider | Needs |
|---|---|---|
| `gemini-…` (e.g. `gemini-3.1-flash-lite`) | Google AI Studio | `GEMINI_API_KEY`: free key at [aistudio.google.com/apikey](https://aistudio.google.com/apikey) |
| `ollama/<name>` (e.g. `ollama/qwen3:8b`) | Local Ollama on your machine | [Ollama](https://ollama.com) installed, model pulled. No key, no limits, slower |
| anything else (e.g. `openai/gpt-oss-20b`) | Groq | `GROQ_API_KEY`: free key at [console.groq.com/keys](https://console.groq.com/keys) |

Two settings in `.env` use these ids:

- **`LLM_MODEL`**: one model, used to read your uploaded resume.
- **`MATCH_MODEL`**: a comma-separated list, used for matching, tailoring and question matching. When one model is rate-limited, overloaded or unreachable, the next one is tried.

**Example: free cloud keys, with local Ollama as the backup**

```
GEMINI_API_KEY=your-gemini-key
GROQ_API_KEY=your-groq-key
LLM_MODEL=openai/gpt-oss-120b
MATCH_MODEL=gemini-3.1-flash-lite,ollama/qwen3:8b,openai/gpt-oss-20b
```

**Example: fully local, no keys**

```sh
ollama pull qwen3:8b       # one time, ~5 GB
```
```
LLM_MODEL=ollama/qwen3:8b
MATCH_MODEL=ollama/qwen3:8b
```

Ollama must be running (`ollama serve`, or the Ollama app) whenever AutoApply runs. The default `OLLAMA_URL` points at localhost, so you only set it if Ollama runs elsewhere.

## 6. Create your login

```sh
pnpm user:create you@example.com
```

It asks for a password of at least 12 characters. The command also applies database migrations, so it fails early if the database from step 4 isn't reachable.

Run it again with the same email to reset your password.

## 7. Start the app

```sh
pnpm dev
```

This builds the shared package, then runs the API (:4561) and the web app (:4560) with hot reload. Keep this terminal open.

If you want production builds instead of hot reload, use `pnpm start`.

Open **http://localhost:4560** and sign in with the email and password from step 6.

Check that the API is up: http://localhost:4561/api/health should return `{"ok":true}`.

## 8. Fill in your data (in the dashboard)

Do these in order. Matching and form filling only use what you give here.

1. **Resume** (`/resume`): upload your resume (PDF or DOCX, max 5 MB). The LLM extracts it; wait until "Extracting information…" finishes. Then click **Use in profile**.
2. **Profile** (`/profile`): check every section and mark it **verified**. Only verified sections count as confirmed facts. AutoApply never invents resume content and never guesses answers.
   - Fill **Preferences → titles**. Discovery only keeps jobs whose title contains one of them.
   - Fill the other preferences (location, work mode, …). Without them those criteria score neutral.
3. **Job sources** (`/jobs`, Sources section): add the public job boards you care about:
   - Board: Greenhouse, Lever or Ashby.
   - Token: the company slug in the board URL, e.g. `stripe` in `boards.greenhouse.io/stripe`.
   - Click **Run all now** to fetch right away (otherwise every 6 hours). **Discover from HN** pulls companies from Hacker News "Who is hiring?".
4. **Jobs** (`/jobs`): new jobs get an AI match score in the background. Save or ignore them, or click **Tailor resume** on one.

## 9. Install the Chrome extension

The extension submits applications from your normal Chrome, with your own sessions and human-like pacing. It also adds an **AutoApply** button on LinkedIn, Indeed, CareerHound and YC job pages.

1. In the dashboard, open **Automation** (`/automation`) and click **Connect extension**. Copy the token. **It is shown only once.**
2. In Chrome, go to `chrome://extensions`.
3. Turn on **Developer mode** (top right).
4. Click **Load unpacked** and select the `apps/extension` folder in this repo.
5. Open the extension's options: click the extension icon → **Settings** (or **Details → Extension options** in `chrome://extensions`).
6. Set:
   - **API URL**: `http://localhost:4561/api` (the default)
   - **Extension token**: paste the token from step 1
7. Click **Save**. It checks the connection and tells you if the token works.
8. Pin the extension (puzzle icon → pin) so you can reach its popup and **Search jobs** form.

After you pull new code, click the reload icon on the extension card in `chrome://extensions`.

## 10. Apply to jobs

**Manually, one job at a time:**

1. On **Jobs**, click **Form** next to a Greenhouse or Ashby job.
2. Click **Prepare application**. Fields it is unsure about go to the **Review** queue (`/review`). Answer them there; you can save answers for reuse.
3. Once the application is `ready`, click **Submit application**. The extension opens the form in a background tab, fills it and submits it.

**Fully automatic:**

On **Automation**, tick **Full automation** (it is off by default). Good/Strong matches are then tailored and prepared on their own. Ready applications are submitted one every 10 minutes, at most 15 per day. Chrome must be open with the extension connected.

Safety rules you can rely on:

- Max 15 successful applications per day.
- Never submits the same application twice.
- Never guesses an answer: unknowns go to Review.
- A CAPTCHA or login wall hands control to you and sends you a notification.
- **Pause all automation** on the Automation page stops everything at once.

Track results on **Applications** (`/applications`) and **Notifications** (`/notifications`).

---

## Other ways to run

### Everything in Docker (db + api + web)

```sh
docker compose up -d --build
```

Then create your login from the host (step 6), which works because the db port is published on 5433.

Inside Docker, `ollama/*` models reach Ollama on your Mac through `host.docker.internal` automatically. Docker on macOS has no GPU access, so run Ollama on the host, not in a container.

### Stop / restart

- `pnpm dev` or `pnpm start`: press `Ctrl+C`.
- Docker database: `docker compose stop db` (data is kept). `docker compose down -v` **deletes all data**.

## 11. Backups (optional, macOS + Docker)

These scripts talk to the Docker containers (`autoapply-db-1`, `autoapply-api-1`), so they need the full-Docker setup above.

```sh
pnpm backup              # one backup now → ~/AutoApply-backups/<timestamp>/
pnpm backup:install      # daily backup at 03:00 via launchd; keeps the newest 14
pnpm restore ~/AutoApply-backups/<timestamp>   # REPLACES current data, asks you to confirm
```

You can also download all your data as one JSON file from **Settings → Download export**.

## Troubleshooting

| Problem | Fix |
|---|---|
| `DATABASE_URL not set` | You skipped step 3, or `.env` isn't in the repo root. |
| `password authentication failed` | The password in `DATABASE_URL` doesn't match `POSTGRES_PASSWORD`. If the Docker volume was created with an old password, change it back, or wipe the database with `docker compose down -v` (deletes data). |
| `ECONNREFUSED …:5433` | Database isn't running: `pnpm db:up` (Docker) or `brew services start postgresql@17` (local). On local Postgres the port must be `5432`. |
| Port 5432 already in use | That's why Docker uses 5433. Keep `5433` in `DATABASE_URL` for path A. |
| `psql not found` on `pnpm db:setup` | Install Postgres (step 1) or use path A. |
| Resume stuck on "Extracting information…" / jobs never get a score | LLM not configured or the key is wrong. Check the API terminal logs and step 5. With Ollama, make sure it is running and the model is pulled. |
| Rate-limit errors from the LLM | Add more models to `MATCH_MODEL` so it can fall back. Jobs wait and retry; they don't fail. |
| No jobs after adding a source | Check **Preferences → titles** in your profile: jobs whose title doesn't match are skipped. |
| Extension says "Not connected" | Paste a fresh token (Automation → Connect extension) in the extension options, and check the API URL ends in `/api`. |
| Extension does nothing after a `git pull` | Reload it in `chrome://extensions`. |

## Development

```sh
pnpm typecheck
pnpm test                # API DB tests need the database running
pnpm --filter @autoapply/extension test   # extension tests; first run: pnpm --filter @autoapply/extension exec playwright install chromium
```

Schema change: edit `apps/api/src/db/schema.ts`, then `pnpm db:generate`, and commit the migration. The API applies it on its next start.

Design docs, decisions and architecture are in `docs/` (an Obsidian vault). Start at `docs/Home.md`. See [CONTRIBUTING.md](CONTRIBUTING.md) before opening a PR.
