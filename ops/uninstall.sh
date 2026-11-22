#!/bin/bash
set -euo pipefail

# Removes the Work Station LaunchAgent: stops it and deletes the plist.
# Never touches your data or backups — those live in
# "~/Library/Application Support/WorkStation/" (see backend/README.md,
# D46), which this script does not read, write or delete.
#
# Usage:
#   ops/uninstall.sh              remove for real
#   ops/uninstall.sh --dry-run    print what would happen, change nothing

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=lib.sh
source "$SCRIPT_DIR/lib.sh"

DRY_RUN=false
if [[ "${1:-}" == "--dry-run" ]]; then
	DRY_RUN=true
fi

echo "== Work Station uninstaller =="
echo

if $DRY_RUN; then
	echo "== --dry-run: not touching launchd or the filesystem =="
	echo "Would run:"
	echo "  launchctl bootout $SERVICE_TARGET"
	echo "Would then remove: $PLIST_DEST"
	echo
	echo "Your data and backups are never touched by this script:"
	echo "  $DATA_DIR"
	exit 0
fi

# bootout fails loudly if the agent isn't currently loaded — that's fine,
# it just means there's nothing running to stop.
if launchctl bootout "$SERVICE_TARGET" >/dev/null 2>&1; then
	echo "OK  stopped and unloaded: $SERVICE_TARGET"
else
	echo "OK  agent was not loaded (nothing to stop)"
fi

if [[ -f "$PLIST_DEST" ]]; then
	rm -f "$PLIST_DEST"
	echo "OK  removed: $PLIST_DEST"
else
	echo "OK  no plist found at $PLIST_DEST (nothing to remove)"
fi

echo
echo "Work Station will no longer start automatically."
echo "Your data and backups were NOT touched — they're still at:"
echo "  $DATA_DIR"
echo "Run ops/install.sh any time to bring it back."
