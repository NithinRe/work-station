"""Local backups (D46): sqlite3.Connection.backup() copies of the database file,
taken on startup, before applying any pending migration, and once a day while
the server keeps running.

A backup failure is logged loudly but never stops the app: the live database
staying available matters more than any one backup succeeding, and a missed
backup is recoverable (the next one, an hour or a day later, isn't).
"""

from __future__ import annotations

import logging
import sqlite3
import threading
from dataclasses import dataclass
from datetime import UTC, datetime
from pathlib import Path

logger = logging.getLogger("work_station")

KEEP_NEWEST = 14
DAILY_INTERVAL_SECONDS = 24 * 60 * 60
_FILENAME_PREFIX = "work_station_"
_TIMESTAMP_FORMAT = "%Y%m%dT%H%M%S%f"


@dataclass(frozen=True)
class BackupFile:
    """One backup on disk, as the Settings page shows it."""

    file_name: str
    created_at: str  # ISO 8601 UTC, same format as every other timestamp (app/ids.py)
    label: str  # why it was taken: startup, daily, pre-migration or manual


def backup_now(database_path: Path, backup_dir: Path, *, label: str) -> Path | None:
    """Copies database_path into backup_dir under a timestamped name, then prunes
    down to the newest KEEP_NEWEST backups in that folder.

    Returns the new backup's path, or None if there was nothing to back up yet
    (no database file) or the backup failed. A failure is logged, never raised.
    """
    if not database_path.exists():
        return None
    try:
        backup_dir.mkdir(parents=True, exist_ok=True)
        # Timestamp first (not the label) so lexicographic filename sort is also
        # chronological order, regardless of which label a given backup carries
        # -- that's what _prune_old_backups relies on to find the newest ones.
        # Microseconds avoid a same-second collision (e.g. a pre-migration backup
        # immediately followed by a startup backup).
        timestamp = datetime.now(UTC).strftime(_TIMESTAMP_FORMAT)
        destination = backup_dir / f"{_FILENAME_PREFIX}{timestamp}_{label}.db"

        source_conn = sqlite3.connect(str(database_path))
        try:
            dest_conn = sqlite3.connect(str(destination))
            try:
                source_conn.backup(dest_conn)
            finally:
                dest_conn.close()
        finally:
            source_conn.close()

        _prune_old_backups(backup_dir)
        logger.info("Database backup (%s) written to %s", label, destination)
        return destination
    except (OSError, sqlite3.Error) as exc:
        logger.error("Database backup (%s) failed, continuing without it: %s", label, exc)
        return None


def list_backups(backup_dir: Path) -> list[Path]:
    """Every backup file in backup_dir, newest first (filenames sort chronologically)."""
    if not backup_dir.is_dir():
        return []
    return sorted(backup_dir.glob(f"{_FILENAME_PREFIX}*.db"), key=lambda p: p.name, reverse=True)


def describe_backup(path: Path) -> BackupFile | None:
    """Reads the time and label back out of a name backup_now wrote, e.g.
    work_station_20260927T091400123456_startup.db. Returns None for a file whose
    name doesn't follow that pattern (e.g. one copied in by hand)."""
    stem = path.stem.removeprefix(_FILENAME_PREFIX)
    timestamp, _, label = stem.partition("_")
    try:
        taken = datetime.strptime(timestamp, _TIMESTAMP_FORMAT).replace(tzinfo=UTC)
    except ValueError:
        return None
    return BackupFile(
        file_name=path.name,
        created_at=taken.strftime("%Y-%m-%dT%H:%M:%SZ"),
        label=label,
    )


def _prune_old_backups(backup_dir: Path) -> None:
    for stale in list_backups(backup_dir)[KEEP_NEWEST:]:
        stale.unlink(missing_ok=True)


def start_daily_backup_thread(database_path: Path, backup_dir: Path) -> threading.Thread:
    """Starts a daemon thread that backs up the database every 24h for as long as
    the process runs.

    Daemon so it can never block the process from exiting -- this is a laptop
    tool with no shutdown handshake to honor (D1/D2), not a service that needs a
    graceful drain.
    """

    def _loop() -> None:
        while True:
            threading.Event().wait(DAILY_INTERVAL_SECONDS)
            backup_now(database_path, backup_dir, label="daily")

    thread = threading.Thread(target=_loop, name="work-station-daily-backup", daemon=True)
    thread.start()
    return thread
