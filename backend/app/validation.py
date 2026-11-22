"""Shared request-body validators used by the work-items, events and artifacts routes.

Plain functions, not a class: there is no shared state between calls, so a module
of functions is simpler than a validator class (KISS).
"""

from __future__ import annotations

from datetime import UTC, date, datetime
from typing import Any

from flask import request

from app.errors import ValidationError


def get_json_body() -> dict[str, Any]:
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        raise ValidationError(
            "Request body must be a JSON object. Send valid JSON with header "
            "'Content-Type: application/json'."
        )
    return data


def require_nonblank_str(data: dict[str, Any], field: str) -> str:
    value = data.get(field)
    if not isinstance(value, str) or not value.strip():
        raise ValidationError(f"'{field}' is required and cannot be blank.")
    return value.strip()


def optional_str(data: dict[str, Any], field: str) -> str | None:
    """A field that may be absent, null, or blank — all three mean 'no value'."""
    if field not in data or data[field] is None:
        return None
    value = data[field]
    if not isinstance(value, str):
        raise ValidationError(f"'{field}' must be text or null.")
    stripped = value.strip()
    return stripped or None


def require_enum(data: dict[str, Any], field: str, allowed: set[str]) -> str:
    value = require_nonblank_str(data, field)
    if value not in allowed:
        raise ValidationError(f"'{field}' must be one of: {', '.join(sorted(allowed))}.")
    return value


def require_due_date(data: dict[str, Any], field: str = "due_date") -> str:
    value = data.get(field)
    if not isinstance(value, str) or not value.strip():
        raise ValidationError(
            f"'{field}' is required and must be a real date in YYYY-MM-DD format."
        )
    value = value.strip()
    try:
        date.fromisoformat(value)
    except ValueError as exc:
        raise ValidationError(
            f"'{field}' must be a real calendar date in YYYY-MM-DD format (got '{value}')."
        ) from exc
    return value


def parse_event_at(raw: Any) -> str:
    """Validate an event timestamp and normalize it to UTC 'YYYY-MM-DDTHH:MM:SSZ'.

    Accepts ISO 8601 with an explicit 'Z' or a numeric offset (e.g. '+05:30').
    A timestamp with no timezone is rejected rather than guessed: the app has
    no way to know what timezone the caller meant, and every stored event_at
    must be an unambiguous UTC instant (matches created_at/updated_at).
    """
    if not isinstance(raw, str) or not raw.strip():
        raise ValidationError("'event_at' must be a date and time, like '2026-09-25T14:30:00Z'.")
    text = raw.strip()
    try:
        parsed = datetime.fromisoformat(text)
    except ValueError as exc:
        raise ValidationError(
            f"'event_at' isn't a valid date and time. Use a format like "
            f"'2026-09-25T14:30:00Z' (got '{text}')."
        ) from exc
    if parsed.tzinfo is None:
        raise ValidationError(
            "'event_at' is missing a timezone, so it's not clear which moment it "
            f"means. Add 'Z' for UTC or an offset like '+05:30' (got '{text}')."
        )
    return parsed.astimezone(UTC).strftime("%Y-%m-%dT%H:%M:%SZ")


def parse_priority(raw: Any) -> int:
    # bool is a subclass of int in Python, so True/False must be rejected explicitly
    # before the isinstance(raw, int) check would otherwise let them through.
    if isinstance(raw, bool) or not isinstance(raw, int):
        raise ValidationError("'priority' must be an integer: 1 (High), 2 (Medium) or 3 (Low).")
    if raw not in {1, 2, 3}:
        raise ValidationError("'priority' must be 1 (High), 2 (Medium) or 3 (Low).")
    return raw
