#!/usr/bin/env bash
# Install the daily 03:00 backup as a launchd agent (macOS). Missed runs (Mac asleep) run at next wake.
set -euo pipefail
REPO="$(cd "$(dirname "$0")/.." && pwd)"
DST="$HOME/Library/LaunchAgents/com.autoapply.backup.plist"
mkdir -p "$HOME/AutoApply-backups" "$HOME/Library/LaunchAgents"
# launchd runs a copy outside ~/Documents (macOS blocks background access there)
mkdir -p "$HOME/.autoapply"
install -m 700 "$REPO/scripts/backup.sh" "$HOME/.autoapply/backup.sh"
sed -e "s#__REPO__/scripts/backup.sh#$HOME/.autoapply/backup.sh#g" -e "s#__HOME__#$HOME#g" "$REPO/scripts/com.autoapply.backup.plist" > "$DST"
launchctl unload "$DST" 2>/dev/null || true
launchctl load "$DST"
echo "installed: $DST (runs $HOME/.autoapply/backup.sh; re-run after editing scripts/backup.sh)"
