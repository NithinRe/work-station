"""Database and backup files are private to this macOS user; responses carry
basic browser security headers (security review follow-up)."""

from __future__ import annotations

import stat
import sys
from pathlib import Path

import pytest
from flask.testing import FlaskClient

from app import create_app

# Windows ignores POSIX permission bits (chmod only toggles read-only), so the
# data folder's privacy there comes from %LOCALAPPDATA% being per-user (SECURITY.md).
posix_only = pytest.mark.skipif(
    sys.platform == "win32", reason="Windows has no POSIX owner-only permission bits"
)


def _mode(path: Path) -> int:
    return stat.S_IMODE(path.stat().st_mode)


@posix_only
def test_database_and_backups_are_readable_by_owner_only(tmp_path: Path) -> None:
    data_dir = tmp_path / "WorkStation"
    db_path = data_dir / "work_station.db"
    backup_dir = data_dir / "backups"

    create_app(db_path, backup_dir=backup_dir, start_daily_backups=False)

    assert _mode(db_path) == 0o600
    assert _mode(data_dir) == 0o700
    assert _mode(backup_dir) == 0o700
    backups = list(backup_dir.glob("*.db"))
    assert backups, "startup should have written a backup"
    assert all(_mode(backup) == 0o600 for backup in backups)


@posix_only
def test_files_created_with_loose_permissions_are_tightened_on_startup(tmp_path: Path) -> None:
    db_path = tmp_path / "work_station.db"
    create_app(db_path, backup_dir=tmp_path / "backups", start_daily_backups=False)
    db_path.chmod(0o644)

    create_app(db_path, backup_dir=tmp_path / "backups", start_daily_backups=False)

    assert _mode(db_path) == 0o600


def test_responses_include_security_headers(client: FlaskClient) -> None:
    response = client.get("/api/work-items")
    assert response.headers["X-Content-Type-Options"] == "nosniff"
    assert response.headers["X-Frame-Options"] == "DENY"
