"""Shared pytest fixtures: a Flask test client backed by a fresh temp-file SQLite
database per test, plus a small helper for creating a valid work item."""

from __future__ import annotations

import os
import tempfile
from collections.abc import Iterator
from pathlib import Path
from typing import Any, cast

import pytest
from flask import Flask
from flask.testing import FlaskClient

from app import create_app


@pytest.fixture
def app(tmp_path: Path) -> Iterator[Flask]:
    db_fd, db_path = tempfile.mkstemp(suffix=".db")
    os.close(db_fd)
    # backup_dir must be a temp dir and the daily thread must stay off in tests:
    # without both, every test run would write real backup files under the
    # developer's actual ~/Library/Application Support/WorkStation (app/config.py's
    # default) and leave a sleeping thread behind per test.
    application = create_app(
        db_path,
        backup_dir=tmp_path / "backups",
        start_daily_backups=False,
    )
    yield application
    os.remove(db_path)


@pytest.fixture
def client(app: Flask) -> FlaskClient:
    return app.test_client()


def make_work_item(client: FlaskClient, **overrides: Any) -> dict[str, Any]:
    """POSTs a valid work item, applying any field overrides, and returns the response body."""
    payload = {
        "title": "Vendor go-live coordination",
        "work_type": "Program management",
        "requester": "Ops director",
        "current_understanding": "Vendor needs test data before go-live",
        "due_date": "2027-04-01",
        "next_action": "Chase vendor for revised test plan",
    }
    payload.update(overrides)
    response = client.post("/api/work-items", json=payload)
    assert response.status_code == 201, response.get_json()
    return cast(dict[str, Any], response.get_json())
