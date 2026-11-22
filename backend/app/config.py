"""Database and backup path resolution, logged at startup so it's always clear
which files are in use.

No other configuration is required: this app has no auth and no external services
(D1/D2 — laptop-only, no login), so there is no secret or required env var to
validate at startup beyond these two optional overrides.
"""

from __future__ import annotations

import logging
import os
import sys
from pathlib import Path

logger = logging.getLogger("work_station")


def default_data_dir() -> Path:
    """The standard per-user data folder for this operating system.

    D51: data lives outside the git checkout, so the database survives a
    `git clean` or a reinstall of the backend code. D73: Windows gets its own
    standard place (%LOCALAPPDATA%) instead of a macOS-style folder.
    """
    if sys.platform == "win32":
        # LOCALAPPDATA is set for every Windows user; the fallback is where it
        # normally points, for the rare shell that strips the environment.
        local_app_data = os.environ.get("LOCALAPPDATA")
        base = Path(local_app_data) if local_app_data else Path.home() / "AppData" / "Local"
        return base / "WorkStation"
    return Path.home() / "Library" / "Application Support" / "WorkStation"


_APP_SUPPORT_DIR = default_data_dir()

DEFAULT_DB_PATH = _APP_SUPPORT_DIR / "work_station.db"
DB_PATH_ENV_VAR = "WORK_STATION_DB_PATH"

DEFAULT_BACKUP_DIR = _APP_SUPPORT_DIR / "backups"
BACKUP_DIR_ENV_VAR = "WORK_STATION_BACKUP_DIR"


def resolve_database_path(database_path: str | Path | None = None) -> Path:
    """Pick the database file: explicit argument (tests pass a temp path) > env var > default."""
    if database_path is not None:
        return Path(database_path)
    env_path = os.environ.get(DB_PATH_ENV_VAR)
    if env_path:
        logger.info("Using database path from %s: %s", DB_PATH_ENV_VAR, env_path)
        return Path(env_path)
    logger.info("%s not set; using default database path: %s", DB_PATH_ENV_VAR, DEFAULT_DB_PATH)
    return DEFAULT_DB_PATH


def resolve_backup_dir(backup_dir: str | Path | None = None) -> Path:
    """Pick the backup folder the same way as the database file: explicit
    argument (tests pass a temp dir) > env var > default."""
    if backup_dir is not None:
        return Path(backup_dir)
    env_dir = os.environ.get(BACKUP_DIR_ENV_VAR)
    if env_dir:
        logger.info("Using backup directory from %s: %s", BACKUP_DIR_ENV_VAR, env_dir)
        return Path(env_dir)
    logger.info(
        "%s not set; using default backup directory: %s", BACKUP_DIR_ENV_VAR, DEFAULT_BACKUP_DIR
    )
    return DEFAULT_BACKUP_DIR
