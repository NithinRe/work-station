#!/bin/bash
set -euo pipefail

# Quick health check for the Work Station LaunchAgent. Read-only — never
# starts, stops or changes anything, so it's always safe to run.
#
# Usage: ops/status.sh

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=lib.sh
source "$SCRIPT_DIR/lib.sh"

echo "== Work Station status =="
echo

# --- Is the agent loaded in launchd? --------------------------------------

if launchctl print "$SERVICE_TARGET" >/dev/null 2>&1; then
	echo "Agent:    loaded ($SERVICE_TARGET)"
else
	echo "Agent:    NOT loaded — run ops/install.sh"
fi

# --- Is the port answering? ------------------------------------------------

if curl -fsS --max-time 2 "$APP_URL" >/dev/null 2>&1; then
	echo "App:      answering at $APP_URL"
else
	echo "App:      NOT answering at $APP_URL"
fi

echo

# --- Last 20 log lines -------------------------------------------------

echo "-- Last 20 lines of stdout.log --"
if [[ -f "$STDOUT_LOG" ]]; then
	tail -n 20 "$STDOUT_LOG"
else
	echo "(no log yet at $STDOUT_LOG)"
fi

echo
echo "-- Last 20 lines of stderr.log --"
if [[ -f "$STDERR_LOG" ]]; then
	tail -n 20 "$STDERR_LOG"
else
	echo "(no log yet at $STDERR_LOG)"
fi

echo

# --- Newest backup ----------------------------------------------------

echo "-- Newest backup --"
if [[ -d "$BACKUP_DIR" ]]; then
	newest="$(find "$BACKUP_DIR" -type f -name '*.db' -exec stat -f '%m %N' {} \; 2>/dev/null | sort -rn | head -n 1 | cut -d' ' -f2-)"
	if [[ -n "$newest" ]]; then
		mtime="$(stat -f '%m' "$newest")"
		now="$(date +%s)"
		age_seconds=$((now - mtime))
		age_hours=$((age_seconds / 3600))
		echo "$(basename "$newest") — ${age_hours}h old"
	else
		echo "(no backups found in $BACKUP_DIR yet)"
	fi
else
	echo "(backup folder doesn't exist yet: $BACKUP_DIR)"
fi
