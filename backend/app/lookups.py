"""Tiny shared fetch-or-404 helpers, used by the work-items, events and artifacts
routes. Kept separate from work_items.py so events.py and artifacts.py can import it
without a circular import (work_items.py, in turn, calls into events.py and
artifacts.py for the nested POST routes)."""

from __future__ import annotations

import sqlite3
from typing import cast

from app.errors import NotFoundError


def fetch_work_item_or_404(conn: sqlite3.Connection, work_item_id: str) -> sqlite3.Row:
    row = conn.execute(
        "SELECT * FROM work_items WHERE work_item_id = ?", (work_item_id,)
    ).fetchone()
    if row is None:
        raise NotFoundError("work item", work_item_id)
    return cast(sqlite3.Row, row)


def fetch_artifact_or_404(conn: sqlite3.Connection, artifact_id: str) -> sqlite3.Row:
    row = conn.execute("SELECT * FROM artifacts WHERE artifact_id = ?", (artifact_id,)).fetchone()
    if row is None:
        raise NotFoundError("artifact", artifact_id)
    return cast(sqlite3.Row, row)


def fetch_event_or_404(conn: sqlite3.Connection, event_id: str) -> sqlite3.Row:
    row = conn.execute("SELECT * FROM work_events WHERE event_id = ?", (event_id,)).fetchone()
    if row is None:
        raise NotFoundError("event", event_id)
    return cast(sqlite3.Row, row)
