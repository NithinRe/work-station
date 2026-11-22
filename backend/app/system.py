"""Settings page routes (D67): where the data lives, the backups, and the app version.

Read-only apart from "Back up now", which reuses backup_now (D46) with the label
"manual", so a manual backup is pruned and permission-restricted exactly like
the startup and daily ones.
"""

from __future__ import annotations

import tomllib
from dataclasses import asdict
from pathlib import Path
from typing import Any

from flask import Blueprint, current_app, jsonify
from flask.typing import ResponseReturnValue

from app.backups import KEEP_NEWEST, backup_now, describe_backup, list_backups
from app.validation import get_json_body

system_bp = Blueprint("system", __name__, url_prefix="/api/system")

# pyproject.toml is the one place the version is written; the backend runs from
# its checkout (ops/install.sh), so the file is always next to app/.
_PYPROJECT = Path(__file__).resolve().parents[1] / "pyproject.toml"
APP_VERSION: str = tomllib.loads(_PYPROJECT.read_text(encoding="utf-8"))["project"]["version"]


def _system_info() -> dict[str, Any]:
    backup_dir = Path(current_app.config["BACKUP_DIR"])
    backups = list_backups(backup_dir)
    latest = describe_backup(backups[0]) if backups else None
    return {
        "version": APP_VERSION,
        "database_path": current_app.config["DATABASE_PATH"],
        "backup_dir": str(backup_dir),
        "backups_kept": KEEP_NEWEST,
        "backup_count": len(backups),
        "last_backup": asdict(latest) if latest else None,
    }


@system_bp.get("/info")
def get_system_info() -> ResponseReturnValue:
    return jsonify(_system_info())


@system_bp.post("/backups")
def create_backup() -> ResponseReturnValue:
    # The body carries nothing, but requiring a JSON body still matters: a JSON
    # Content-Type can't be sent cross-site without a CORS preflight this app never
    # answers, so another website open in the browser can't press this button 14
    # times and push the older backups out of the folder.
    get_json_body()
    created = backup_now(
        Path(current_app.config["DATABASE_PATH"]),
        Path(current_app.config["BACKUP_DIR"]),
        label="manual",
    )
    if created is None:
        # backup_now already logged the underlying OSError / sqlite3.Error.
        return jsonify(
            {
                "error": "The backup could not be written. Check that the backup folder "
                "exists and has free space, then try again. Details are in the server log."
            }
        ), 500
    return jsonify(_system_info()), 201
