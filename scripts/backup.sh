#!/usr/bin/env bash
# Backup Postgres + resume storage volume (Phase 10, ADR 0011). Keeps the newest $KEEP backups.
set -euo pipefail
export PATH="/usr/local/bin:/opt/homebrew/bin:$PATH"
# talks to the containers directly (no repo files): launchd may not read ~/Documents (macOS privacy)
DB_C="${DB_CONTAINER:-autoapply-db-1}"
API_C="${API_CONTAINER:-autoapply-api-1}"
DEST="${BACKUP_DIR:-$HOME/AutoApply-backups}"
KEEP="${BACKUP_KEEP:-14}"
TS="$(date +%Y%m%d-%H%M%S)"
OUT="$DEST/$TS"
umask 077
mkdir -p "$OUT"

docker exec "$DB_C" pg_dump -U autoapply -d autoapply -Fc > "$OUT/db.dump"
# the api container already mounts the volume: no extra image needed
docker exec "$API_C" tar czf - -C /repo/storage . > "$OUT/storage.tgz"
[ -s "$OUT/db.dump" ] || { echo "empty db dump" >&2; exit 1; }
chmod 600 "$OUT"/*

# retention: newest $KEEP directories only (names sort by time)
ls -1d "$DEST"/2*/ | sort -r | tail -n +"$((KEEP + 1))" | while read -r d; do rm -rf "$d"; done
echo "backup ok: $OUT ($(du -sh "$OUT" | cut -f1))"
