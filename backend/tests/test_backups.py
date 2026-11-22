"""app/backups.py — local database backups (D46). Taken on startup, before a
pending migration, and daily while the server runs; a failure is logged, never
raised, since a missed backup must never take the app down (covered by
test_migration_runner_backs_up_before_a_pending_migration in
test_db_foundations.py for the pre-migration trigger; this file tests
backup_now and pruning directly)."""

from __future__ import annotations

import sqlite3
from pathlib import Path

from app.backups import KEEP_NEWEST, backup_now


def _make_database(path: Path) -> None:
    conn = sqlite3.connect(str(path))
    conn.execute("CREATE TABLE t (x TEXT)")
    conn.execute("INSERT INTO t VALUES ('hello')")
    conn.commit()
    conn.close()


def test_backup_now_copies_the_database(tmp_path: Path) -> None:
    db_path = tmp_path / "source.db"
    _make_database(db_path)
    backup_dir = tmp_path / "backups"

    result = backup_now(db_path, backup_dir, label="test")

    assert result is not None
    assert result.exists()
    conn = sqlite3.connect(str(result))
    rows = conn.execute("SELECT * FROM t").fetchall()
    conn.close()
    assert rows == [("hello",)]


def test_backup_now_returns_none_when_database_does_not_exist_yet(tmp_path: Path) -> None:
    db_path = tmp_path / "does-not-exist.db"
    backup_dir = tmp_path / "backups"

    result = backup_now(db_path, backup_dir, label="test")

    assert result is None
    assert not backup_dir.exists()  # nothing to back up, so nothing was created


def test_backup_now_prunes_to_the_newest_14(tmp_path: Path) -> None:
    db_path = tmp_path / "source.db"
    _make_database(db_path)
    backup_dir = tmp_path / "backups"

    for _ in range(KEEP_NEWEST + 3):
        backup_now(db_path, backup_dir, label="test")

    remaining = list(backup_dir.glob("*.db"))
    assert len(remaining) == KEEP_NEWEST


def test_backup_now_keeps_the_newest_files_when_pruning(tmp_path: Path) -> None:
    db_path = tmp_path / "source.db"
    _make_database(db_path)
    backup_dir = tmp_path / "backups"

    paths = [backup_now(db_path, backup_dir, label="test") for _ in range(KEEP_NEWEST + 1)]
    first_backup = paths[0]

    assert first_backup is not None
    assert not first_backup.exists()  # oldest one pruned away
    remaining = list(backup_dir.glob("*.db"))
    assert len(remaining) == KEEP_NEWEST


def test_backup_now_failure_is_logged_not_raised(tmp_path: Path) -> None:
    db_path = tmp_path / "source.db"
    _make_database(db_path)
    # backup_dir's parent path component is a plain file, so creating the
    # backup folder fails with NotADirectoryError (an OSError) -- backup_now
    # must swallow that rather than let it propagate and crash the caller.
    blocking_file = tmp_path / "not_a_directory"
    blocking_file.write_text("blocking")
    backup_dir = blocking_file / "backups"

    result = backup_now(db_path, backup_dir, label="test")

    assert result is None
