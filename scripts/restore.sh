#!/usr/bin/env bash
# Restore a backup made by backup.sh. Overwrites the current database and resume files. Never run automatically.
set -euo pipefail
export PATH="/usr/local/bin:/opt/homebrew/bin:$PATH"
cd "$(dirname "$0")/.."
SRC="${1:?usage: pnpm restore <backup dir>}"
[ -f "$SRC/db.dump" ] && [ -f "$SRC/storage.tgz" ] || { echo "no db.dump/storage.tgz in $SRC" >&2; exit 1; }
read -r -p "This REPLACES all current AutoApply data with $SRC. Type 'restore' to continue: " ok
[ "$ok" = restore ] || { echo "aborted"; exit 1; }

docker compose stop api
docker compose exec -T db pg_restore -U autoapply -d autoapply --clean --if-exists --no-owner < "$SRC/db.dump"
docker compose run --rm -T --no-deps --entrypoint sh api -c 'rm -rf /repo/storage/* && tar xzf - -C /repo/storage' < "$SRC/storage.tgz"
docker compose start api
echo "restored from $SRC"
