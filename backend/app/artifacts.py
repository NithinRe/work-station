"""Artifact routes (links only, no uploads — D20). Artifacts are editable and
deletable (D27); unlike events they carry no history or status side effects.
Every write here also bumps the parent work item's updated_at (D51's "any
successful write" rule explicitly names link edits)."""

from __future__ import annotations

import sqlite3

from flask import Blueprint, jsonify
from flask.typing import ResponseReturnValue

from app.db import get_db
from app.errors import ValidationError, translate_integrity_error
from app.ids import new_id, utc_now_iso
from app.lookups import fetch_artifact_or_404, fetch_work_item_or_404
from app.validation import get_json_body, optional_str, require_nonblank_str

artifacts_bp = Blueprint("artifacts", __name__, url_prefix="/api/artifacts")


def _touch_work_item(conn: sqlite3.Connection, work_item_id: str, when: str) -> None:
    conn.execute(
        "UPDATE work_items SET updated_at = ? WHERE work_item_id = ?", (when, work_item_id)
    )


def create_artifact_for_work_item(work_item_id: str) -> ResponseReturnValue:
    """Handles POST /api/work-items/<work_item_id>/artifacts."""
    conn = get_db()
    fetch_work_item_or_404(conn, work_item_id)
    data = get_json_body()

    file_name = require_nonblank_str(data, "file_name")
    link = require_nonblank_str(data, "link")
    description = optional_str(data, "description")

    artifact_id = new_id()
    now = utc_now_iso()
    try:
        conn.execute(
            """
            INSERT INTO artifacts
                (artifact_id, work_item_id, file_name, link, description, created_at)
            VALUES (?, ?, ?, ?, ?, ?)
            """,
            (artifact_id, work_item_id, file_name, link, description, now),
        )
        _touch_work_item(conn, work_item_id, now)
        conn.commit()
    except sqlite3.IntegrityError as exc:
        conn.rollback()
        raise translate_integrity_error(exc) from exc

    row = fetch_artifact_or_404(conn, artifact_id)
    return jsonify(dict(row)), 201


@artifacts_bp.route("/<artifact_id>", methods=["PATCH"])
def update_artifact(artifact_id: str) -> ResponseReturnValue:
    conn = get_db()
    artifact = fetch_artifact_or_404(conn, artifact_id)
    data = get_json_body()

    updates: dict[str, str | None] = {}
    if "file_name" in data:
        updates["file_name"] = require_nonblank_str(data, "file_name")
    if "link" in data:
        updates["link"] = require_nonblank_str(data, "link")
    if "description" in data:
        updates["description"] = optional_str(data, "description")

    if not updates:
        raise ValidationError(
            "Nothing to update — editable fields are file_name, link and description."
        )

    set_clause = ", ".join(f"{field} = ?" for field in updates)
    params = [*updates.values(), artifact_id]
    now = utc_now_iso()
    try:
        conn.execute(f"UPDATE artifacts SET {set_clause} WHERE artifact_id = ?", params)
        _touch_work_item(conn, artifact["work_item_id"], now)
        conn.commit()
    except sqlite3.IntegrityError as exc:
        conn.rollback()
        raise translate_integrity_error(exc) from exc

    updated = fetch_artifact_or_404(conn, artifact_id)
    return jsonify(dict(updated)), 200


@artifacts_bp.route("/<artifact_id>", methods=["DELETE"])
def delete_artifact(artifact_id: str) -> ResponseReturnValue:
    conn = get_db()
    artifact = fetch_artifact_or_404(conn, artifact_id)
    now = utc_now_iso()
    conn.execute("DELETE FROM artifacts WHERE artifact_id = ?", (artifact_id,))
    _touch_work_item(conn, artifact["work_item_id"], now)
    conn.commit()
    return "", 204
