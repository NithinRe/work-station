"""Work-item routes: list/search/filter, create, read, edit, delete, and the
status-transition endpoints (Update, Mark done, Cancel, Reopen — D41).

No repository/service class here (KISS/YAGNI — see core-python): this is one
resource, one module of functions, each doing its own validate-then-query.
"""

from __future__ import annotations

import sqlite3
from typing import Any

from flask import Blueprint, jsonify, request
from flask.typing import ResponseReturnValue

from app.artifacts import create_artifact_for_work_item
from app.constants import (
    CLOSED_STATUSES,
    CREATABLE_STATUSES,
    EVENT_TYPES,
    OVERDUE_ELIGIBLE_STATUSES,
    STATUSES,
    WORK_TYPES,
)
from app.db import get_db
from app.errors import ConflictError, ValidationError, translate_integrity_error
from app.events import PAUSE_RESUME_TRANSITIONS, check_pause_resume_transition, insert_event
from app.ids import local_today_str, new_id, utc_now_iso
from app.lookups import fetch_work_item_or_404
from app.validation import (
    get_json_body,
    optional_str,
    parse_event_at,
    parse_priority,
    require_due_date,
    require_enum,
    require_nonblank_str,
)

work_items_bp = Blueprint("work_items", __name__, url_prefix="/api/work-items")


def serialize_work_item(row: sqlite3.Row, today_str: str | None = None) -> dict[str, Any]:
    today_str = today_str or local_today_str()
    item = dict(row)
    # D44: Paused is deliberately excluded, even though it's still open — a
    # chosen pause is not lateness.
    item["is_overdue"] = row["status"] in OVERDUE_ELIGIBLE_STATUSES and row["due_date"] < today_str
    return item


def _load_work_item_detail(conn: sqlite3.Connection, work_item_id: str) -> dict[str, Any]:
    """Item plus its full history and links — the shape used by GET and every
    status-transition endpoint, so the screen always gets a complete refresh
    in one response instead of a second trip (D37)."""
    item = fetch_work_item_or_404(conn, work_item_id)
    events = conn.execute(
        "SELECT * FROM work_events WHERE work_item_id = ? ORDER BY event_at DESC, rowid DESC",
        (work_item_id,),
    ).fetchall()
    artifacts = conn.execute(
        "SELECT * FROM artifacts WHERE work_item_id = ? ORDER BY created_at ASC",
        (work_item_id,),
    ).fetchall()
    result = serialize_work_item(item)
    result["events"] = [dict(event) for event in events]
    result["artifacts"] = [dict(artifact) for artifact in artifacts]
    return result


def _escape_like(term: str) -> str:
    # Backslash is the ESCAPE character used in the LIKE clauses below, so it must
    # be escaped first, before the characters LIKE treats as wildcards.
    return term.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")


@work_items_bp.route("", methods=["GET"])
def list_work_items() -> ResponseReturnValue:
    conn = get_db()
    conditions: list[str] = []
    params: list[object] = []

    search = request.args.get("search")
    if search and search.strip():
        pattern = f"%{_escape_like(search.strip())}%"
        conditions.append(
            "(LOWER(title) LIKE LOWER(?) ESCAPE '\\' "
            "OR LOWER(requester) LIKE LOWER(?) ESCAPE '\\' "
            "OR LOWER(current_understanding) LIKE LOWER(?) ESCAPE '\\' "
            "OR LOWER(COALESCE(next_action, '')) LIKE LOWER(?) ESCAPE '\\')"
        )
        params.extend([pattern, pattern, pattern, pattern])

    status = request.args.get("status")
    if status:
        if status not in STATUSES:
            raise ValidationError(f"'status' filter must be one of: {', '.join(sorted(STATUSES))}.")
        conditions.append("status = ?")
        params.append(status)

    work_type = request.args.get("work_type")
    if work_type:
        if work_type not in WORK_TYPES:
            raise ValidationError(
                f"'work_type' filter must be one of: {', '.join(sorted(WORK_TYPES))}."
            )
        conditions.append("work_type = ?")
        params.append(work_type)

    priority_raw = request.args.get("priority")
    if priority_raw is not None:
        try:
            priority = int(priority_raw)
        except ValueError as exc:
            raise ValidationError("'priority' filter must be 1, 2 or 3.") from exc
        priority = parse_priority(priority)
        conditions.append("priority = ?")
        params.append(priority)

    today_str = local_today_str()
    if request.args.get("overdue", "").lower() == "true":
        conditions.append("status IN ('Active', 'Waiting') AND due_date < ?")
        params.append(today_str)

    where_clause = f"WHERE {' AND '.join(conditions)}" if conditions else ""
    # D13 sort: open group (Active/Waiting/Paused) first, then Done, then
    # Cancelled. Within open: priority ascending, Paused sorts after
    # Active/Waiting at the same priority (D44), then due date soonest first.
    # Done and Cancelled each sort by updated_at newest first (D51: newest
    # closed on top) — the CASE columns go NULL outside their group, so they
    # don't affect ordering there.
    query = f"""
        SELECT * FROM work_items
        {where_clause}
        ORDER BY
            CASE
                WHEN status IN ('Active', 'Waiting', 'Paused') THEN 0
                WHEN status = 'Done' THEN 1
                ELSE 2
            END,
            CASE WHEN status IN ('Active', 'Waiting', 'Paused') THEN priority END ASC,
            CASE WHEN status IN ('Active', 'Waiting', 'Paused') THEN (status = 'Paused') END ASC,
            CASE WHEN status IN ('Active', 'Waiting', 'Paused') THEN due_date END ASC,
            CASE WHEN status NOT IN ('Active', 'Waiting', 'Paused') THEN updated_at END DESC
    """
    rows = conn.execute(query, params).fetchall()
    items = [serialize_work_item(row, today_str) for row in rows]
    return jsonify(items), 200


@work_items_bp.route("", methods=["POST"])
def create_work_item() -> ResponseReturnValue:
    data = get_json_body()

    title = require_nonblank_str(data, "title")
    work_type = require_enum(data, "work_type", WORK_TYPES)
    requester = require_nonblank_str(data, "requester")
    current_understanding = require_nonblank_str(data, "current_understanding")
    due_date = require_due_date(data)
    next_action = require_nonblank_str(data, "next_action")

    # D9: a new item starts open. The client may pick Active or Waiting (already
    # blocked on someone else at creation) but never Paused, Done or Cancelled.
    if "status" in data:
        status = data["status"]
        if not isinstance(status, str) or status not in CREATABLE_STATUSES:
            raise ValidationError(
                "'status' for a new work item must be 'Active' or 'Waiting' (or "
                "omitted, which defaults to 'Active'). A new item cannot start "
                "Paused, Done or Cancelled."
            )
    else:
        status = "Active"

    priority = parse_priority(data["priority"]) if "priority" in data else 2

    now = utc_now_iso()
    work_item_id = new_id()
    conn = get_db()
    try:
        conn.execute(
            """
            INSERT INTO work_items (
                work_item_id, title, work_type, requester, current_understanding,
                status, priority, next_action, due_date, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                work_item_id,
                title,
                work_type,
                requester,
                current_understanding,
                status,
                priority,
                next_action,
                due_date,
                now,
                now,
            ),
        )
        conn.commit()
    except sqlite3.IntegrityError as exc:
        conn.rollback()
        raise translate_integrity_error(exc) from exc

    row = fetch_work_item_or_404(conn, work_item_id)
    return jsonify(serialize_work_item(row)), 201


@work_items_bp.route("/<work_item_id>", methods=["GET"])
def get_work_item(work_item_id: str) -> ResponseReturnValue:
    conn = get_db()
    return jsonify(_load_work_item_detail(conn, work_item_id)), 200


@work_items_bp.route("/<work_item_id>", methods=["PATCH"])
def update_work_item(work_item_id: str) -> ResponseReturnValue:
    conn = get_db()
    current = fetch_work_item_or_404(conn, work_item_id)
    data = get_json_body()

    # v2 (D41): Edit no longer touches status. Active<->Waiting and Pause/Resume
    # go through Update; Done, Cancel and Reopen have their own endpoints.
    if "status" in data:
        raise ValidationError(
            "Use Update, Mark done, Cancel or Reopen to change status — Edit no "
            "longer sets it directly."
        )

    title = require_nonblank_str(data, "title") if "title" in data else current["title"]
    work_type = (
        require_enum(data, "work_type", WORK_TYPES) if "work_type" in data else current["work_type"]
    )
    requester = (
        require_nonblank_str(data, "requester") if "requester" in data else current["requester"]
    )
    current_understanding = (
        require_nonblank_str(data, "current_understanding")
        if "current_understanding" in data
        else current["current_understanding"]
    )
    due_date = require_due_date(data) if "due_date" in data else current["due_date"]
    priority = parse_priority(data["priority"]) if "priority" in data else current["priority"]

    # --- next_action (D23, D51) ---
    # Status can't change through this endpoint (rejected above), so "closed"
    # is simply the item's current status; a closed item's next_action always
    # stays null, whatever the request sends.
    is_closed = current["status"] in CLOSED_STATUSES
    if is_closed:
        next_action = None
    elif "next_action" in data:
        raw_next_action = data["next_action"]
        is_blank = raw_next_action is None or (
            isinstance(raw_next_action, str) and not raw_next_action.strip()
        )
        if is_blank:
            raise ValidationError(
                "'next_action' is required while a work item is open (Active, "
                "Waiting or Paused) and cannot be blank."
            )
        if not isinstance(raw_next_action, str):
            raise ValidationError("'next_action' must be text.")
        next_action = raw_next_action.strip()
    else:
        next_action = current["next_action"]

    # --- priority/due_date change with a reason -> one Update event (D14) ---
    change_parts: list[str] = []
    if priority != current["priority"]:
        change_parts.append(f"Priority {current['priority']} → {priority}")
    if due_date != current["due_date"]:
        change_parts.append(f"Due date {current['due_date']} → {due_date}")
    raw_change_reason = data.get("change_reason")
    change_reason: str | None = None
    add_change_event = False
    if change_parts and isinstance(raw_change_reason, str) and raw_change_reason.strip():
        change_reason = raw_change_reason.strip()
        add_change_event = True

    now = utc_now_iso()
    try:
        conn.execute(
            """
            UPDATE work_items
            SET title = ?, work_type = ?, requester = ?, current_understanding = ?,
                priority = ?, next_action = ?, due_date = ?, updated_at = ?
            WHERE work_item_id = ?
            """,
            (
                title,
                work_type,
                requester,
                current_understanding,
                priority,
                next_action,
                due_date,
                now,
                work_item_id,
            ),
        )
        if add_change_event:
            insert_event(
                conn,
                work_item_id,
                "Update",
                "; ".join(change_parts),
                reason=change_reason,
                event_at=now,
            )
        conn.commit()
    except sqlite3.IntegrityError as exc:
        conn.rollback()
        raise translate_integrity_error(exc) from exc

    updated = fetch_work_item_or_404(conn, work_item_id)
    return jsonify(serialize_work_item(updated)), 200


@work_items_bp.route("/<work_item_id>", methods=["DELETE"])
def delete_work_item(work_item_id: str) -> ResponseReturnValue:
    conn = get_db()
    item = fetch_work_item_or_404(conn, work_item_id)
    data = get_json_body()

    confirm_title = data.get("confirm_title")
    if not isinstance(confirm_title, str) or confirm_title != item["title"]:
        raise ValidationError(
            "'confirm_title' must exactly match this item's current title "
            f"('{item['title']}') to confirm permanent deletion."
        )

    # ON DELETE CASCADE (with PRAGMA foreign_keys=ON, set on every connection in
    # app/db.py) removes this item's events and artifacts along with it (D15).
    conn.execute("DELETE FROM work_items WHERE work_item_id = ?", (work_item_id,))
    conn.commit()
    return "", 204


@work_items_bp.route("/<work_item_id>/updates", methods=["POST"])
def create_update(work_item_id: str) -> ResponseReturnValue:
    """The Update dialog (D37, D45): one event plus optional item-field changes,
    saved together in one transaction so the client never has to make a second
    trip to reflect them."""
    conn = get_db()
    item = fetch_work_item_or_404(conn, work_item_id)
    data = get_json_body()

    if item["status"] in CLOSED_STATUSES:
        raise ConflictError("Reopen this item before updating it.")

    event_type = require_enum(data, "event_type", EVENT_TYPES)
    summary = require_nonblank_str(data, "summary")
    reason = optional_str(data, "reason")
    git_commit = optional_str(data, "git_commit")
    event_at = parse_event_at(data["event_at"]) if "event_at" in data else utc_now_iso()

    # D30: Pause and Resume must say why.
    if event_type in PAUSE_RESUME_TRANSITIONS and reason is None:
        raise ValidationError(f"A '{event_type}' event needs a reason explaining why.")

    # --- the Active/Waiting switch (D45) ---
    status_provided = "status" in data
    new_open_status: str | None = None
    if status_provided:
        if event_type in PAUSE_RESUME_TRANSITIONS:
            raise ValidationError(
                "'status' can't be sent together with a Pause or Resume event — "
                "the event itself changes the status."
            )
        if item["status"] == "Paused":
            raise ConflictError(
                "This item is Paused. Add a Resume event before changing its status."
            )
        candidate_status = data["status"]
        if not isinstance(candidate_status, str) or candidate_status not in {"Active", "Waiting"}:
            raise ValidationError("'status' must be 'Active' or 'Waiting'.")
        new_open_status = candidate_status

    # Pause/Resume transition, validated against the item's current status (D10).
    transition_status = check_pause_resume_transition(event_type, item["status"])

    current_understanding = (
        require_nonblank_str(data, "current_understanding")
        if "current_understanding" in data
        else item["current_understanding"]
    )
    next_action = (
        require_nonblank_str(data, "next_action") if "next_action" in data else item["next_action"]
    )
    due_date = require_due_date(data) if "due_date" in data else item["due_date"]

    final_status = transition_status or new_open_status or item["status"]
    # Only the explicit Active<->Waiting switch gets a bookkeeping entry — a
    # Pause/Resume transition already IS the event that records the change.
    status_switch_changed = new_open_status is not None and new_open_status != item["status"]
    due_date_changed = due_date != item["due_date"]

    # Coordinator decision: a changed status and/or due date write ONE joined
    # bookkeeping event (matching PATCH's D14 join style), not one event per
    # field — history must not turn into an activity log, and a single vendor
    # reply shouldn't produce three rows.
    change_parts: list[str] = []
    if status_switch_changed:
        change_parts.append(f"Status {item['status']} → {final_status}")
    if due_date_changed:
        change_parts.append(f"Due date {item['due_date']} → {due_date}")

    now = utc_now_iso()
    try:
        conn.execute(
            """
            UPDATE work_items
            SET current_understanding = ?, next_action = ?, due_date = ?,
                status = ?, updated_at = ?
            WHERE work_item_id = ?
            """,
            (current_understanding, next_action, due_date, final_status, now, work_item_id),
        )

        insert_event(
            conn,
            work_item_id,
            event_type,
            summary,
            reason=reason,
            git_commit=git_commit,
            event_at=event_at,
        )

        if change_parts:
            insert_event(
                conn,
                work_item_id,
                "Update",
                "; ".join(change_parts),
                reason=reason,
                event_at=now,
            )

        conn.commit()
    except sqlite3.IntegrityError as exc:
        conn.rollback()
        raise translate_integrity_error(exc) from exc

    return jsonify(_load_work_item_detail(conn, work_item_id)), 201


@work_items_bp.route("/<work_item_id>/done", methods=["POST"])
def mark_done(work_item_id: str) -> ResponseReturnValue:
    conn = get_db()
    item = fetch_work_item_or_404(conn, work_item_id)
    data = get_json_body()

    if item["status"] == "Paused":
        raise ConflictError("Resume this item before marking it done.")
    if item["status"] == "Done":
        raise ConflictError("This item is already marked done.")
    if item["status"] == "Cancelled":
        raise ConflictError("This item is cancelled. Reopen it before marking it done.")

    completion_note = optional_str(data, "completion_note")
    now = utc_now_iso()
    try:
        conn.execute(
            "UPDATE work_items SET status = 'Done', next_action = NULL, updated_at = ? "
            "WHERE work_item_id = ?",
            (now, work_item_id),
        )
        # D31: contract wording is lowercase "Marked done".
        insert_event(
            conn, work_item_id, "Update", "Marked done", reason=completion_note, event_at=now
        )
        conn.commit()
    except sqlite3.IntegrityError as exc:
        conn.rollback()
        raise translate_integrity_error(exc) from exc

    return jsonify(_load_work_item_detail(conn, work_item_id)), 200


@work_items_bp.route("/<work_item_id>/cancel", methods=["POST"])
def cancel_work_item(work_item_id: str) -> ResponseReturnValue:
    conn = get_db()
    item = fetch_work_item_or_404(conn, work_item_id)
    data = get_json_body()

    if item["status"] == "Cancelled":
        raise ConflictError("This item is already cancelled.")
    if item["status"] == "Done":
        raise ConflictError("This item is done. Reopen it before cancelling.")

    # D16: cancelling always needs a reason, saved as a Decision event.
    reason = require_nonblank_str(data, "reason")
    now = utc_now_iso()
    try:
        conn.execute(
            "UPDATE work_items SET status = 'Cancelled', next_action = NULL, updated_at = ? "
            "WHERE work_item_id = ?",
            (now, work_item_id),
        )
        insert_event(conn, work_item_id, "Decision", "Cancelled", reason=reason, event_at=now)
        conn.commit()
    except sqlite3.IntegrityError as exc:
        conn.rollback()
        raise translate_integrity_error(exc) from exc

    return jsonify(_load_work_item_detail(conn, work_item_id)), 200


@work_items_bp.route("/<work_item_id>/reopen", methods=["POST"])
def reopen_work_item(work_item_id: str) -> ResponseReturnValue:
    conn = get_db()
    item = fetch_work_item_or_404(conn, work_item_id)
    data = get_json_body()

    if item["status"] not in CLOSED_STATUSES:
        raise ConflictError("This item is already open.")

    # D42: reopening always goes to Active and always needs a next_action —
    # a closed item has none, and every open item must say what happens next.
    next_action = require_nonblank_str(data, "next_action")
    reason = optional_str(data, "reason")
    now = utc_now_iso()
    try:
        conn.execute(
            "UPDATE work_items SET status = 'Active', next_action = ?, updated_at = ? "
            "WHERE work_item_id = ?",
            (next_action, now, work_item_id),
        )
        insert_event(conn, work_item_id, "Update", "Reopened", reason=reason, event_at=now)
        conn.commit()
    except sqlite3.IntegrityError as exc:
        conn.rollback()
        raise translate_integrity_error(exc) from exc

    return jsonify(_load_work_item_detail(conn, work_item_id)), 200


@work_items_bp.route("/<work_item_id>/artifacts", methods=["POST"])
def create_artifact(work_item_id: str) -> ResponseReturnValue:
    return create_artifact_for_work_item(work_item_id)
