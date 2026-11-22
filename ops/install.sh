#!/bin/bash
set -euo pipefail

# Installs the Work Station LaunchAgent so it starts automatically at login
# and restarts itself if it ever crashes — you never have to remember to
# start it by hand. Safe to re-run any time (e.g. after moving the repo):
# it always removes any previous copy of the agent before installing the
# freshly rendered one, so there's never a stale or duplicate agent.
#
# Usage:
#   ops/install.sh              install for real
#   ops/install.sh --dry-run    check prerequisites and render/lint the
#                                plist, but print the launchctl commands
#                                instead of running them, and never touch
#                                ~/Library/LaunchAgents or port 5050.

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=lib.sh
source "$SCRIPT_DIR/lib.sh"

DRY_RUN=false
if [[ "${1:-}" == "--dry-run" ]]; then
	DRY_RUN=true
fi

echo "== Work Station installer =="
echo

# --- Prerequisite checks -----------------------------------------------
# Fail fast and loud, one clear reason at a time, before touching anything.

if [[ ! -x "$VENV_PYTHON" ]]; then
	echo "ERROR: backend virtualenv not found at $VENV_PYTHON" >&2
	echo "  Fix: cd backend && python3 -m venv .venv && ./.venv/bin/pip install --upgrade pip && \\" >&2
	echo "       ./.venv/bin/pip install -r requirements-dev.txt" >&2
	exit 1
fi
echo "OK  backend virtualenv found: $VENV_PYTHON"

if [[ ! -f "$WSGI_PATH" ]]; then
	echo "ERROR: $WSGI_PATH is missing — is REPO_DIR ($REPO_DIR) actually the work-station checkout?" >&2
	exit 1
fi
echo "OK  wsgi.py found: $WSGI_PATH"

if [[ ! -f "$FRONTEND_INDEX" ]]; then
	echo "ERROR: frontend is not built — $FRONTEND_INDEX is missing" >&2
	echo "  Fix: cd frontend && export NVM_DIR=\"\$HOME/.nvm\" && . \"\$NVM_DIR/nvm.sh\" && nvm use && npm install && npm run build" >&2
	exit 1
fi
echo "OK  frontend build found: $FRONTEND_INDEX"

if port_in_use; then
	if port_is_our_app; then
		echo "OK  port $PORT is already answering as Work Station — will replace that instance"
	else
		echo "ERROR: port $PORT is already in use by something that isn't Work Station." >&2
		echo "  Fix: run 'lsof -nP -iTCP:$PORT -sTCP:LISTEN' to see what's using it, then stop that process." >&2
		echo "  (Port 5000 is taken by macOS AirPlay Receiver on this Mac — that's why this app uses 5050.)" >&2
		exit 1
	fi
else
	echo "OK  port $PORT is free"
fi

echo

# --- Render the plist ----------------------------------------------------
# Always render to a temp file first and lint it before it goes anywhere
# real, so a bad template never reaches ~/Library/LaunchAgents.

rendered_plist="$(mktemp -t com.workstation.app.plist)"
trap 'rm -f "$rendered_plist"' EXIT

sed \
	-e "s|__PYTHON_BIN__|$VENV_PYTHON|g" \
	-e "s|__WSGI_PATH__|$WSGI_PATH|g" \
	-e "s|__WORKING_DIR__|$BACKEND_DIR|g" \
	-e "s|__STDOUT_LOG__|$STDOUT_LOG|g" \
	-e "s|__STDERR_LOG__|$STDERR_LOG|g" \
	"$PLIST_TEMPLATE" >"$rendered_plist"

if ! plutil -lint "$rendered_plist" >/dev/null; then
	echo "ERROR: rendered plist failed plutil -lint — this is a bug in the template, not your setup." >&2
	plutil -lint "$rendered_plist" >&2 || true
	exit 1
fi
echo "OK  rendered plist is valid XML ($rendered_plist)"

# --- Logs folder ----------------------------------------------------------

mkdir -p "$LOG_DIR"
echo "OK  log folder ready: $LOG_DIR"

if $DRY_RUN; then
	echo
	echo "== --dry-run: not touching launchd or ~/Library/LaunchAgents =="
	echo "Would copy rendered plist to: $PLIST_DEST"
	echo "Would run:"
	echo "  launchctl bootout $SERVICE_TARGET            (ignored if not currently loaded)"
	echo "  launchctl bootstrap gui/$(id -u) \"$PLIST_DEST\""
	echo "Would then wait for $APP_URL to answer and print it."
	exit 0
fi

# --- Install for real -----------------------------------------------------

cp "$rendered_plist" "$PLIST_DEST"
echo "OK  installed plist: $PLIST_DEST"

# bootout fails loudly if the agent isn't currently loaded (e.g. first
# install) — that's expected, not an error, so it's excluded from set -e.
launchctl bootout "$SERVICE_TARGET" >/dev/null 2>&1 || true
launchctl bootstrap "gui/$(id -u)" "$PLIST_DEST"
echo "OK  loaded into launchd: $SERVICE_TARGET"

echo -n "Waiting for the app to answer at $APP_URL "
if wait_for_app 15; then
	echo "— up."
else
	echo "— TIMED OUT after 15s."
	echo "ERROR: the agent is loaded but nothing answered at $APP_URL in time." >&2
	echo "  Check the logs: tail -n 50 \"$STDERR_LOG\"" >&2
	echo "  Or run: ops/status.sh" >&2
	exit 1
fi

echo
echo "Work Station is installed and running:"
echo "  $APP_URL"
echo
echo "It will start automatically every time you log in, and restart itself"
echo "if it ever crashes. Nothing to remember."
