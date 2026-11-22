"""Work-event helpers and the Pause/Resume state machine (D10, D17, D30).

An event is either a plain history entry (Discovery, Update, Decision) or one
that also flips the work item's status (Pause -> Paused, Resume -> Active).
`insert_event` and `check_pause_resume_transition` are shared with the
`POST /api/work-items/<id>/updates` route in app/work_items.py, which writes
the event row and any status change in one transaction so the status column
and the event history can never disagree (D10). The only route left here is
`PATCH /api/events/<id>` (v2 removed `POST /api/work-items/<id>/events` — see
api-contract.md).
"""

from __future__ import annotations

import sqlite3

from flask import Blueprint, jsonify
from flask.typing import ResponseReturnValue

from app.db import get_db
from app.errors import ConflictError, ValidationError, translate_integrity_error
from app.ids import new_id, utc_now_iso
from app.lookups import fetch_event_or_404
from app.validation import get_json_body, optional_str, parse_event_at, require_nonblank_str

events_bp = Blueprint("events", __name__, url_prefix="/api/events")

# event_type -> (status it requires the item to currently be in, status it sets).
PAUSE_RESUME_TRANSITIONS: dict[str, tuple[set[str], str]] = {
    "Pause": ({"Active", "Waiting"}, "Paused"),
    "Resume": ({"Paused"}, "Active"),
}


def check_pause_resume_transition(event_type: str, current_status: str) -> str | None:
    """Returns the work item's new status for a Pause/Resume event, or None for
    any other event type (which has no status side effect).

    Raises ConflictError if the item's current status doesn't allow this
    transition (D10) — e.g. Pause on an already-Paused or Done item.
    """
    if event_type not in PAUSE_RESUME_TRANSITIONS:
        return None
    allowed_from, target_status = PAUSE_RESUME_TRANSITIONS[event_type]
    if current_status not in allowed_from:
        allowed_list = " or ".join(sorted(allowed_from))
        raise ConflictError(
            f"Can't {event_type.lower()} this item — it's currently {current_status}, "
            f"and {event_type} only works from {allowed_list}."
        )
    return target_status


def insert_event(
    conn: sqlite3.Connection,
    work_item_id: str,
    event_type: str,
    summary: str,
    *,
    reason: str | None = None,
    git_commit: str | None = None,
    event_at: str | None = None,
) -> str:
    """Inserts one work_events row and returns its id.

    Does not commit: the caller runs this inside a larger transaction (the
    work item's own row update), so status and history are written together
    or not at all.
    """
    event_id = new_id()
    conn.execute(
        """
        INSERT INTO work_events
            (event_id, work_item_id, event_type, summary, reason, git_commit, event_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)
        """,
        (
            event_id,
            work_item_id,
            event_type,
            summary,
            reason,
            git_commit,
            event_at or utc_now_iso(),
        ),
    )
    return event_id


@events_bp.route("/<event_id>", methods=["PATCH"])
def update_event(event_id: str) -> ResponseReturnValue:
    conn = get_db()
    event = fetch_event_or_404(conn, event_id)
    data = get_json_body()

    locked_fields = {"event_type", "work_item_id", "event_id"} & data.keys()
    if locked_fields:
        raise ValidationError(
            f"Can't change {', '.join(sorted(locked_fields))} on an event. Its type "
            "and which work item it belongs to are permanent — add a new event "
            "instead if you made a mistake."
        )

    updates: dict[str, str | None] = {}
    if "summary" in data:
        updates["summary"] = require_nonblank_str(data, "summary")
    if "reason" in data:
        new_reason = optional_str(data, "reason")
        if new_reason is None and event["event_type"] in ("Pause", "Resume"):
            raise ValidationError(
                f"A '{event['event_type']}' event's reason can't be cleared — "
                "Pause and Resume always need to say why."
            )
        updates["reason"] = new_reason
    if "git_commit" in data:
        updates["git_commit"] = optional_str(data, "git_commit")
    if "event_at" in data:
        updates["event_at"] = parse_event_at(data["event_at"])

    if not updates:
        raise ValidationError(
            "Nothing to update — editable fields are summary, reason, git_commit and event_at."
        )

    set_clause = ", ".join(f"{field} = ?" for field in updates)
    params = [*updates.values(), event_id]
    now = utc_now_iso()
    try:
        conn.execute(f"UPDATE work_events SET {set_clause} WHERE event_id = ?", params)
        # D51: every successful write bumps the parent item's updated_at too.
        conn.execute(
            "UPDATE work_items SET updated_at = ? WHERE work_item_id = ?",
            (now, event["work_item_id"]),
        )
        conn.commit()
    except sqlite3.IntegrityError as exc:
        conn.rollback()
        raise translate_integrity_error(exc) from exc

    updated = fetch_event_or_404(conn, event_id)
    return jsonify(dict(updated)), 200
