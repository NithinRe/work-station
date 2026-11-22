"""SQLite connection management and the numbered-migration runner (D24).

No ORM: every query elsewhere in the app is plain, parameterized SQL against a
sqlite3.Connection. This module's only job is opening that connection correctly
(row access by column name, foreign keys on) and applying migrations/*.sql files
in order, tracked with SQLite's PRAGMA user_version so startup is idempotent.
"""

from __future__ import annotations

import logging
import sqlite3
from pathlib import Path
from typing import cast

from flask import current_app, g

from app.backups import backup_now

logger = logging.getLogger("work_station")

MIGRATIONS_DIR = Path(__file__).resolve().parent.parent / "migrations"


def _connect(database_path: str) -> sqlite3.Connection:
    conn = sqlite3.connect(database_path)
    conn.row_factory = sqlite3.Row
    # SQLite defaults this OFF (verified: PRAGMA foreign_keys reports 0 on a fresh
    # connection). Without it, ON DELETE CASCADE (D15) silently does nothing.
    conn.execute("PRAGMA foreign_keys = ON")
    # The server handles concurrent requests on a per-request connection (see
    # get_db below); SQLite's default is to fail immediately with "database is
    # locked" when a writer collides with another writer. Waiting up to 5s lets
    # one request's short write finish before the next one gives up.
    conn.execute("PRAGMA busy_timeout = 5000")
    return conn


def get_db() -> sqlite3.Connection:
    """Return the request-scoped connection, opening one on first use."""
    if "db" not in g:
        g.db = _connect(current_app.config["DATABASE_PATH"])
    return cast(sqlite3.Connection, g.db)


def close_db(_exception: BaseException | None = None) -> None:
    conn = g.pop("db", None)
    if conn is not None:
        conn.close()


def _pending_migrations(current_version: int, migrations_dir: Path) -> list[tuple[int, Path]]:
    pending = []
    for path in migrations_dir.glob("*.sql"):
        number = int(path.name.split("_", 1)[0])
        if number > current_version:
            pending.append((number, path))
    pending.sort(key=lambda item: item[0])
    return pending


def _apply_migration(conn: sqlite3.Connection, script: str, version: int) -> None:
    """Runs one migration script and bumps PRAGMA user_version, as a single
    all-or-nothing unit.

    executescript() commits any transaction that's already open before it starts,
    but it does NOT wrap the script's own statements in a transaction — each DDL
    statement in the script auto-commits as it runs (verified: a script with a
    failing second statement leaves the first statement's table behind). Wrapping
    the script text in explicit BEGIN/COMMIT forces SQLite to treat the whole
    migration, including the version bump, as one transaction; on failure we roll
    back so a broken migration leaves both the schema and user_version untouched.
    """
    wrapped = f"BEGIN;\n{script}\nPRAGMA user_version = {version};\nCOMMIT;"
    try:
        conn.executescript(wrapped)
    except sqlite3.Error:
        conn.rollback()
        raise


def init_db_schema(
    database_path: str,
    migrations_dir: Path | None = None,
    backup_dir: Path | None = None,
) -> int:
    """Apply any migration files newer than the database's current PRAGMA user_version.

    Returns the resulting schema version. Safe to call on every startup: a database
    already at the latest version applies nothing. `migrations_dir` defaults to the
    real migrations/ folder; tests point it at a temp directory to exercise a
    deliberately broken migration without touching the real one.

    If `backup_dir` is given and there's at least one pending migration, a
    "pre-migration" backup (D46) is taken before applying anything — a backup
    failure here is logged but never blocks the migration from running.
    """
    migrations_dir = migrations_dir or MIGRATIONS_DIR
    conn = _connect(database_path)
    try:
        current_version = conn.execute("PRAGMA user_version").fetchone()[0]
        pending = _pending_migrations(current_version, migrations_dir)
        if pending and backup_dir is not None:
            backup_now(Path(database_path), backup_dir, label="pre-migration")
        for number, path in pending:
            logger.info("Applying migration %s (%s)", number, path.name)
            _apply_migration(conn, path.read_text(), number)
            current_version = number
        return int(current_version)
    finally:
        conn.close()
