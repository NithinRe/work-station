"""Foundations that sit under every route: PRAGMA foreign_keys, the migration
runner, and translating a raw SQLite CHECK failure into a clear 400 (D18, D24)."""

from __future__ import annotations

import sqlite3
from pathlib import Path

import pytest
from flask import Flask

from app.db import get_db, init_db_schema
from app.errors import ValidationError, translate_integrity_error


def test_foreign_keys_pragma_is_on_for_every_connection(app: Flask) -> None:
    with app.app_context():
        conn = get_db()
        value = conn.execute("PRAGMA foreign_keys").fetchone()[0]
    assert value == 1


def test_busy_timeout_pragma_is_set_for_every_connection(app: Flask) -> None:
    # Lets one request's short write finish before a concurrent one gives up,
    # instead of failing immediately with "database is locked".
    with app.app_context():
        conn = get_db()
        value = conn.execute("PRAGMA busy_timeout").fetchone()[0]
    assert value == 5000


def test_cascade_delete_actually_removes_child_rows(app: Flask) -> None:
    # A direct DB-level check that ON DELETE CASCADE (D15) is not silently a no-op,
    # which is exactly what happens if PRAGMA foreign_keys were ever OFF.
    with app.app_context():
        conn = get_db()
        now = "2026-09-25T00:00:00Z"
        conn.execute(
            "INSERT INTO work_items VALUES (?,?,?,?,?,?,?,?,?,?,?)",
            (
                "wi-1",
                "Title",
                "Project",
                "req",
                "understanding",
                "Active",
                2,
                "next",
                "2026-09-25",
                now,
                now,
            ),
        )
        conn.execute(
            "INSERT INTO work_events VALUES (?,?,?,?,?,?,?)",
            ("ev-1", "wi-1", "Discovery", "summary", None, None, now),
        )
        conn.commit()

        conn.execute("DELETE FROM work_items WHERE work_item_id = 'wi-1'")
        conn.commit()

        remaining = conn.execute("SELECT * FROM work_events WHERE work_item_id = 'wi-1'").fetchall()
        assert remaining == []


def test_pause_reason_check_constraint_rejects_null_reason_at_the_db_level(app: Flask) -> None:
    # D30's CHECK is a second lock below the app's own validation (D18 principle):
    # this proves the constraint itself rejects a NULL reason on a Pause row, not
    # just the app-level check in app/events.py.
    with app.app_context():
        conn = get_db()
        now = "2026-09-25T00:00:00Z"
        conn.execute(
            "INSERT INTO work_items VALUES (?,?,?,?,?,?,?,?,?,?,?)",
            (
                "wi-2",
                "Title",
                "Project",
                "req",
                "understanding",
                "Active",
                2,
                "next",
                "2026-09-25",
                now,
                now,
            ),
        )
        conn.commit()
        with pytest.raises(sqlite3.IntegrityError):
            conn.execute(
                "INSERT INTO work_events VALUES (?,?,?,?,?,?,?)",
                ("ev-2", "wi-2", "Pause", "Paused", None, None, now),
            )


# tmp_path, not tempfile.mkstemp(): mkstemp leaves its file handle open, and
# Windows refuses to delete an open file (found by the first Windows CI run).
def test_migration_runner_is_idempotent(tmp_path: Path) -> None:
    db_path = tmp_path / "test.db"
    first_version = init_db_schema(str(db_path))
    second_version = init_db_schema(str(db_path))
    assert first_version == second_version
    assert first_version >= 1


def test_migration_runner_creates_all_three_tables(tmp_path: Path) -> None:
    db_path = tmp_path / "test.db"
    init_db_schema(str(db_path))
    conn = sqlite3.connect(db_path)
    tables = {
        row[0]
        for row in conn.execute("SELECT name FROM sqlite_master WHERE type = 'table'").fetchall()
    }
    conn.close()
    assert {"work_items", "work_events", "artifacts"}.issubset(tables)


def test_broken_migration_leaves_schema_and_version_unchanged(tmp_path: Path) -> None:
    # Proves the fix for executescript()'s own behavior: without an explicit
    # BEGIN/COMMIT wrapper it auto-commits each DDL statement as it runs, so a
    # migration that fails partway would otherwise leave a half-applied table
    # behind AND silently keep the old user_version. Here migration 001 must
    # succeed and commit, and the deliberately-broken 002 must leave both the
    # schema and the version exactly as 001 left them.
    db_path = tmp_path / "broken_migration.db"
    migrations_dir = tmp_path / "migrations"
    migrations_dir.mkdir()
    (migrations_dir / "001_ok.sql").write_text("CREATE TABLE ok_table (x TEXT);")
    (migrations_dir / "002_broken.sql").write_text(
        "CREATE TABLE half_applied (x TEXT);\nTHIS IS NOT VALID SQL;"
    )

    with pytest.raises(sqlite3.Error):
        init_db_schema(str(db_path), migrations_dir=migrations_dir)

    conn = sqlite3.connect(str(db_path))
    try:
        version = conn.execute("PRAGMA user_version").fetchone()[0]
        tables = {
            row[0]
            for row in conn.execute(
                "SELECT name FROM sqlite_master WHERE type = 'table'"
            ).fetchall()
        }
    finally:
        conn.close()

    assert version == 1  # only migration 001 ever committed
    assert "ok_table" in tables
    assert "half_applied" not in tables  # 002's partial DDL was rolled back


def test_migration_runner_backs_up_before_a_pending_migration(tmp_path: Path) -> None:
    db_path = tmp_path / "with_backup.db"
    migrations_dir = tmp_path / "migrations"
    migrations_dir.mkdir()
    (migrations_dir / "001_ok.sql").write_text("CREATE TABLE ok_table (x TEXT);")
    backup_dir = tmp_path / "backups"

    init_db_schema(str(db_path), migrations_dir=migrations_dir, backup_dir=backup_dir)

    backups = list(backup_dir.glob("*pre-migration*.db"))
    assert len(backups) == 1


@pytest.mark.parametrize(
    ("check_text", "expected_snippet"),
    [
        ("CHECK constraint failed: work_type IN (\n 'Project')", "work_type"),
        ("CHECK constraint failed: priority IN (1, 2, 3)", "priority"),
        ("CHECK constraint failed: date(due_date, '+0 days') IS due_date", "due_date"),
        (
            "CHECK constraint failed: status IN (\n 'Active', 'Waiting')",
            "status",
        ),
        (
            "CHECK constraint failed: status IN ('Done', 'Cancelled') OR next_action IS NOT NULL",
            "next_action",
        ),
        (
            "CHECK constraint failed: event_type NOT IN ('Pause', 'Resume') "
            "OR length(trim(coalesce(reason, ''))) > 0",
            "Pause or Resume",
        ),
        ("NOT NULL constraint failed: work_items.title", "title"),
        ("FOREIGN KEY constraint failed", "does not exist"),
    ],
)
def test_translate_integrity_error_gives_a_plain_english_message(
    check_text: str, expected_snippet: str
) -> None:
    exc = sqlite3.IntegrityError(check_text)
    result = translate_integrity_error(exc)
    assert isinstance(result, ValidationError)
    assert expected_snippet in str(result)
    # never leak the raw SQLite CHECK expression text to the client
    assert "CHECK constraint failed" not in str(result)


def test_translate_integrity_error_fallback_never_echoes_raw_sqlite_text() -> None:
    # A constraint this module's app-level checks don't recognize (e.g. from a
    # future CHECK it hasn't been taught about yet) must still come back as a
    # plain-English 400, not the raw SQLite message containing the CHECK
    # expression's SQL text.
    exc = sqlite3.IntegrityError("CHECK constraint failed: some_new_column IN ('a', 'b', 'c')")
    result = translate_integrity_error(exc)
    assert isinstance(result, ValidationError)
    assert "some_new_column" not in str(result)
    assert "CHECK constraint failed" not in str(result)
