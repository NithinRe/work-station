#!/bin/bash
set -euo pipefail

# Run this after pulling or making code changes: rebuilds the frontend,
# runs the backend tests, and only THEN restarts the running agent. If the
# build or tests fail, the script stops immediately and the currently
# running version keeps serving — a bad change never takes down the app
# you use every day.
#
# Usage:
#   ops/update.sh              rebuild, test, restart for real
#   ops/update.sh --dry-run    print what would run, change nothing

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=lib.sh
source "$SCRIPT_DIR/lib.sh"

DRY_RUN=false
if [[ "${1:-}" == "--dry-run" ]]; then
	DRY_RUN=true
fi

echo "== Work Station update =="
echo

if ! $DRY_RUN && ! launchctl print "$SERVICE_TARGET" >/dev/null 2>&1; then
	echo "ERROR: the agent isn't installed yet ($SERVICE_TARGET not loaded)." >&2
	echo "  Fix: run ops/install.sh first. There's nothing running yet to update." >&2
	exit 1
fi

if $DRY_RUN; then
	echo "== --dry-run: not building, testing or touching launchd =="
	echo "Would run:"
	echo "  cd \"$FRONTEND_DIR\" && export NVM_DIR=\"\$HOME/.nvm\" && . \"\$NVM_DIR/nvm.sh\" && nvm use && npm run build"
	echo "  \"$VENV_PYTHON\" -m pytest -q  (run from $BACKEND_DIR)"
	echo "  truncate $STDOUT_LOG / $STDERR_LOG if either is over $((MAX_LOG_BYTES / 1024 / 1024)) MB"
	echo "  launchctl kickstart -k $SERVICE_TARGET"
	echo "Would then wait for $APP_URL to answer and print it."
	exit 0
fi

# --- Rebuild the frontend --------------------------------------------------
# nvm use picks up the pinned Node version from frontend/.nvmrc (22.23.3) —
# the global default Node on this machine is older and can't build Angular 22.

echo "-- Rebuilding frontend --"
(
	cd "$FRONTEND_DIR"
	export NVM_DIR="$HOME/.nvm"
	# shellcheck source=/dev/null
	. "$NVM_DIR/nvm.sh"
	nvm use
	npm run build
)
echo "OK  frontend build succeeded"
echo

# --- Run backend tests ------------------------------------------------

echo "-- Running backend tests --"
if ! (cd "$BACKEND_DIR" && "$VENV_PYTHON" -m pytest -q); then
	echo
	echo "ERROR: backend tests failed. Stopping here — the running app was NOT restarted" >&2
	echo "  and is still serving the previous, working version." >&2
	exit 1
fi
echo "OK  backend tests passed"
echo

# --- Log housekeeping, then restart ----------------------------------------
# Truncate now, right before the restart, so launchd reopens each file
# fresh when it respawns the process (see lib.sh's truncate_if_large).

echo "-- Restarting the agent --"
truncate_if_large "$STDOUT_LOG"
truncate_if_large "$STDERR_LOG"

launchctl kickstart -k "$SERVICE_TARGET"
echo "OK  restart requested: $SERVICE_TARGET"

echo -n "Waiting for the app to answer at $APP_URL "
if wait_for_app 15; then
	echo "— up."
else
	echo "— TIMED OUT after 15s."
	echo "ERROR: restart was requested but nothing answered at $APP_URL in time." >&2
	echo "  Check the logs: tail -n 50 \"$STDERR_LOG\"" >&2
	echo "  Or run: ops/status.sh" >&2
	exit 1
fi

echo
echo "Work Station is up to date and running:"
echo "  $APP_URL"
