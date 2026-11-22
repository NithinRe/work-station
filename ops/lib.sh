#!/bin/bash
# Shared paths and helper functions for the Work Station ops scripts.
#
# This file is sourced (not executed) by install.sh, uninstall.sh, status.sh
# and update.sh, so the label, file paths and port logic live in exactly one
# place — a script that computed its own copy of PLIST_DEST or APP_URL could
# quietly drift out of sync with the others and mask a real bug behind a
# false "it works" (DRY: these values have one authoritative definition).

# Resolve the repo root from this file's own location, so the ops scripts
# work no matter what directory they're invoked from.
REPO_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
BACKEND_DIR="$REPO_DIR/backend"
FRONTEND_DIR="$REPO_DIR/frontend"
VENV_PYTHON="$BACKEND_DIR/.venv/bin/python"
WSGI_PATH="$BACKEND_DIR/wsgi.py"
FRONTEND_INDEX="$FRONTEND_DIR/dist/work-station/browser/index.html"

LABEL="com.workstation.app"
PLIST_TEMPLATE="$REPO_DIR/ops/com.workstation.app.plist.template"
PLIST_DEST="$HOME/Library/LaunchAgents/$LABEL.plist"
SERVICE_TARGET="gui/$(id -u)/$LABEL"

LOG_DIR="$HOME/Library/Logs/WorkStation"
STDOUT_LOG="$LOG_DIR/stdout.log"
STDERR_LOG="$LOG_DIR/stderr.log"

# Waitress logs almost nothing in normal use (see backend/README.md), so
# this ceiling only ever matters if something starts going wrong and the
# logs begin filling up — see the truncate_if_large comment below.
MAX_LOG_BYTES=$((5 * 1024 * 1024))

DATA_DIR="$HOME/Library/Application Support/WorkStation"
BACKUP_DIR="$DATA_DIR/backups"

PORT="${WORK_STATION_PORT:-5050}"
APP_URL="http://127.0.0.1:$PORT/"

# True if something is listening on $PORT.
port_in_use() {
	lsof -nP -iTCP:"$PORT" -sTCP:LISTEN >/dev/null 2>&1
}

# True if whatever is answering on $PORT looks like this app, identified by
# the <title> the built Angular index.html always carries — distinguishes
# "port already ours, safe to restart" from "port taken by something else".
port_is_our_app() {
	curl -fsS --max-time 2 "$APP_URL" 2>/dev/null | grep -qE "<title>Work Station</title>"
}

# Polls $APP_URL every second until it answers or $1 seconds pass (default
# 15). Returns 1 on timeout so callers can report a clear failure instead of
# hanging forever or claiming success too early.
wait_for_app() {
	local timeout="${1:-15}"
	local waited=0
	while ! curl -fsS --max-time 2 "$APP_URL" >/dev/null 2>&1; do
		if ((waited >= timeout)); then
			return 1
		fi
		sleep 1
		waited=$((waited + 1))
	done
	return 0
}

# Truncates a log file in place if it has grown past MAX_LOG_BYTES.
#
# Only call this right BEFORE the agent (re)starts, never while it's
# running: launchd opens StandardOutPath/StandardErrorPath fresh each time
# the job is spawned, so truncating just before a restart is clean. Doing it
# while waitress is still holding the file open would leave its write
# position past the new (shorter) end of file — the next writes would land
# past a hole of zero bytes instead of at the top, which defeats the point.
truncate_if_large() {
	local file="$1"
	if [[ -f "$file" ]]; then
		local size
		size=$(stat -f%z "$file" 2>/dev/null || echo 0)
		if ((size > MAX_LOG_BYTES)); then
			: >"$file"
			echo "  truncated $(basename "$file") (was over $((MAX_LOG_BYTES / 1024 / 1024)) MB)"
		fi
	fi
}
