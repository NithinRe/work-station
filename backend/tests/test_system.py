"""app/system.py — the Settings page's data and backups section (D67)."""

from __future__ import annotations

from pathlib import Path

from flask import Flask
from flask.testing import FlaskClient

from app.backups import KEEP_NEWEST, describe_backup


def test_info_reports_paths_version_and_the_startup_backup(app: Flask, client: FlaskClient) -> None:
    response = client.get("/api/system/info")

    assert response.status_code == 200
    body = response.get_json()
    assert body["version"] == "0.1.0"
    assert body["database_path"] == app.config["DATABASE_PATH"]
    assert body["backup_dir"] == app.config["BACKUP_DIR"]
    assert body["backups_kept"] == KEEP_NEWEST
    # A fresh test database gets a pre-migration and a startup backup (D46).
    assert body["backup_count"] == 2
    assert body["last_backup"]["label"] == "startup"
    assert body["last_backup"]["created_at"].endswith("Z")


def test_info_when_no_backup_exists_yet(app: Flask, client: FlaskClient) -> None:
    for file in Path(app.config["BACKUP_DIR"]).glob("*.db"):
        file.unlink()

    body = client.get("/api/system/info").get_json()

    assert body["backup_count"] == 0
    assert body["last_backup"] is None


def test_back_up_now_writes_a_manual_backup(client: FlaskClient) -> None:
    before = client.get("/api/system/info").get_json()["backup_count"]

    response = client.post("/api/system/backups", json={})

    assert response.status_code == 201
    body = response.get_json()
    assert body["backup_count"] == before + 1
    assert body["last_backup"]["label"] == "manual"


def test_back_up_now_requires_a_json_body(client: FlaskClient) -> None:
    # A plain form post is what another website could send without a CORS
    # preflight; it must not be able to trigger backups (and pruning).
    before = client.get("/api/system/info").get_json()["backup_count"]

    response = client.post("/api/system/backups", data="x=1")

    assert response.status_code == 400
    assert client.get("/api/system/info").get_json()["backup_count"] == before


def test_back_up_now_failure_returns_a_plain_error(app: Flask, client: FlaskClient) -> None:
    # A plain file where the backup folder should be makes backup_now fail.
    blocking_file = Path(app.config["BACKUP_DIR"]).parent / "not_a_directory"
    blocking_file.write_text("blocking")
    app.config["BACKUP_DIR"] = str(blocking_file / "backups")

    response = client.post("/api/system/backups", json={})

    assert response.status_code == 500
    assert "could not be written" in response.get_json()["error"]


def test_describe_backup_ignores_files_not_named_by_the_app(tmp_path: Path) -> None:
    assert describe_backup(tmp_path / "work_station_copied-by-hand.db") is None


def test_describe_backup_reads_time_and_label() -> None:
    described = describe_backup(Path("work_station_20260927T091400123456_pre-migration.db"))

    assert described is not None
    assert described.created_at == "2026-09-27T09:14:00Z"
    assert described.label == "pre-migration"
