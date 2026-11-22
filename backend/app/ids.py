"""ID and timestamp helpers.

IDs are uuid4 text (no ORM, no auto-increment integers — D24). Timestamps are ISO 8601
UTC with a trailing 'Z', e.g. 2026-09-25T14:30:00Z, matching docs/data-model.md.
"""

from __future__ import annotations

import uuid
from datetime import UTC, date, datetime


def new_id() -> str:
    return str(uuid.uuid4())


def utc_now_iso() -> str:
    return datetime.now(UTC).strftime("%Y-%m-%dT%H:%M:%SZ")


def local_today_str() -> str:
    """Today's date on this machine, YYYY-MM-DD.

    Used for the overdue check, which is defined against the user's local calendar
    date (the app runs only on the user's own laptop — D1), not UTC.
    """
    return date.today().isoformat()
