#!/usr/bin/env bash
# Create the AutoApply role + database on a locally installed Postgres (no Docker).
# Reads DATABASE_URL from .env; connects as a superuser (default: your OS user, as Homebrew/Postgres.app set up).
# Override the admin connection with PGADMIN_URL=postgres://postgres:pw@localhost:5432/postgres
set -euo pipefail
cd "$(dirname "$0")/.."

[ -f .env ] || { echo "No .env — run: cp .env.example .env" >&2; exit 1; }
set -a; . ./.env; set +a
: "${DATABASE_URL:?DATABASE_URL not set in .env}"
command -v psql >/dev/null || { echo "psql not found. macOS: brew install postgresql@17 && brew services start postgresql@17" >&2; exit 1; }

# postgres://user:pass@host:port/db
re='^postgres(ql)?://([^:]+):([^@]*)@([^:/]+):?([0-9]*)/([^?]+)'
[[ $DATABASE_URL =~ $re ]] || { echo "Can't parse DATABASE_URL (expected postgres://user:pass@host:port/db)" >&2; exit 1; }
user=${BASH_REMATCH[2]} pass=${BASH_REMATCH[3]} host=${BASH_REMATCH[4]} port=${BASH_REMATCH[5]:-5432} db=${BASH_REMATCH[6]}
admin=${PGADMIN_URL:-postgres://$host:$port/postgres}

psql "$admin" -v ON_ERROR_STOP=1 -q -v u="$user" -v p="$pass" -v d="$db" <<'SQL'
SELECT format('CREATE ROLE %I LOGIN PASSWORD %L', :'u', :'p') WHERE NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = :'u') \gexec
SELECT format('ALTER ROLE %I PASSWORD %L', :'u', :'p') \gexec
SELECT format('CREATE DATABASE %I OWNER %I', :'d', :'u') WHERE NOT EXISTS (SELECT 1 FROM pg_database WHERE datname = :'d') \gexec
SQL
echo "Database '$db' ready on $host:$port for role '$user'. Migrations run when the API boots."
