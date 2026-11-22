"""Custom exceptions and Flask error handlers.

Every handler returns {"error": "<plain-English message>"} — what failed and, where
possible, how to fix it. No traceback is ever sent to the client; unexpected errors
are logged server-side and answered with a generic 500.
"""

from __future__ import annotations

import logging
import sqlite3

from flask import Flask, jsonify
from flask.typing import ResponseReturnValue
from werkzeug.exceptions import HTTPException

logger = logging.getLogger("work_station")


class ValidationError(Exception):
    """Request body or query string failed a validation rule. Maps to 400."""


class NotFoundError(Exception):
    """The requested resource does not exist. Maps to 404."""

    def __init__(self, resource: str, resource_id: str) -> None:
        self.resource = resource
        self.resource_id = resource_id
        super().__init__(
            f"No {resource} found with id '{resource_id}'. Check the ID and try again."
        )


class ConflictError(Exception):
    """The request conflicts with the resource's current state. Maps to 409."""


# Ordered most-specific-first: some CHECK expressions are substrings of others
# (e.g. every work_items status CHECK contains "status IN ("), so the first match
# wins and must be the narrowest one. Verified against actual sqlite3.IntegrityError
# text for this schema (see migrations/001_create_tables.sql) before writing this.
_CHECK_MESSAGES: list[tuple[str, str]] = [
    (
        "OR next_action IS NOT NULL",
        "An open work item (Active, Waiting or Paused) must have a next_action. "
        "Provide one, or set status to Done or Cancelled.",
    ),
    (
        "OR length(trim(coalesce(reason, ''))) > 0",
        "A Pause or Resume event requires a reason. Say why you're pausing or resuming.",
    ),
    (
        "length(trim(title))",
        "'title' is required and cannot be blank.",
    ),
    (
        "length(trim(requester))",
        "'requester' is required and cannot be blank.",
    ),
    (
        "length(trim(current_understanding))",
        "'current_understanding' is required and cannot be blank.",
    ),
    (
        "length(trim(summary))",
        "'summary' is required and cannot be blank.",
    ),
    (
        "length(trim(file_name))",
        "'file_name' is required and cannot be blank.",
    ),
    (
        "length(trim(link))",
        "'link' is required and cannot be blank.",
    ),
    (
        "work_type IN (",
        "'work_type' must be one of: Project, Program management, Data processing, "
        "Ad-hoc request, Research, Prototype, Support.",
    ),
    (
        "date(due_date",
        "'due_date' must be a real calendar date in YYYY-MM-DD format.",
    ),
    (
        "priority IN (1, 2, 3)",
        "'priority' must be 1 (High), 2 (Medium) or 3 (Low).",
    ),
    (
        "event_type IN (",
        "'event_type' must be one of: Discovery, Update, Decision, Pause, Resume.",
    ),
    (
        "status IN (",
        "'status' must be one of: Active, Waiting, Paused, Done, Cancelled.",
    ),
]


def translate_integrity_error(exc: sqlite3.IntegrityError) -> ValidationError:
    """Turn a raw SQLite constraint failure into a plain-English 400 message.

    App code validates input before it reaches the database, so this is a safety
    net for anything that slips through — it must surface as a clear 400, never a
    500 with a raw SQLite string.
    """
    text = str(exc)
    for needle, message in _CHECK_MESSAGES:
        if needle in text:
            return ValidationError(message)
    if "NOT NULL constraint failed" in text:
        column = text.rsplit(".", 1)[-1]
        return ValidationError(f"'{column}' is required and cannot be blank.")
    if "FOREIGN KEY constraint failed" in text:
        return ValidationError(
            "This refers to a work item that does not exist (or was deleted). Check the ID."
        )
    # Fallback for a constraint this list doesn't recognize yet. Never echo the raw
    # SQLite text here — it can contain the CHECK expression's SQL, which isn't
    # something the person using the app should have to read.
    logger.warning("Unrecognized database constraint violation: %s", text)
    return ValidationError(
        "That change isn't allowed by one of the tracker's data rules. "
        "Double-check the values you entered and try again."
    )


def register_error_handlers(app: Flask) -> None:
    @app.errorhandler(ValidationError)
    def handle_validation_error(exc: ValidationError) -> ResponseReturnValue:
        return jsonify({"error": str(exc)}), 400

    @app.errorhandler(NotFoundError)
    def handle_not_found_error(exc: NotFoundError) -> ResponseReturnValue:
        return jsonify({"error": str(exc)}), 404

    @app.errorhandler(ConflictError)
    def handle_conflict_error(exc: ConflictError) -> ResponseReturnValue:
        return jsonify({"error": str(exc)}), 409

    @app.errorhandler(sqlite3.IntegrityError)
    def handle_integrity_error(exc: sqlite3.IntegrityError) -> ResponseReturnValue:
        return jsonify({"error": str(translate_integrity_error(exc))}), 400

    @app.errorhandler(HTTPException)
    def handle_http_exception(exc: HTTPException) -> ResponseReturnValue:
        # Keeps Flask/Werkzeug's own errors (404 on an unknown URL, 405 on a
        # disallowed method, malformed request line, etc.) as JSON instead of HTML.
        status = exc.code or 500
        return jsonify({"error": exc.description or "Request failed."}), status

    @app.errorhandler(Exception)
    def handle_unexpected_error(exc: Exception) -> ResponseReturnValue:
        logger.exception("Unexpected error handling request")
        return jsonify(
            {"error": "An unexpected server error occurred. Check the server logs for details."}
        ), 500
