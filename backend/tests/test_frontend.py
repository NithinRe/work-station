"""app/frontend.py — serves the built Angular app from the same origin as the
API (D1: laptop-only tool, one server, no CORS). Uses its own app instances
per test (not the shared `client` fixture) so each one controls frontend_dir
directly."""

from __future__ import annotations

from pathlib import Path

from flask import Flask

from app import create_app


def _build_app(tmp_path: Path, frontend_dir: Path) -> Flask:
    return create_app(
        tmp_path / "test.db",
        backup_dir=tmp_path / "backups",
        frontend_dir=frontend_dir,
        start_daily_backups=False,
    )


def test_missing_frontend_build_shows_explanation_page(tmp_path: Path) -> None:
    app = _build_app(tmp_path, tmp_path / "no_such_frontend_dir")
    client = app.test_client()

    response = client.get("/")

    assert response.status_code == 200
    assert response.content_type.startswith("text/html")
    body = response.get_data(as_text=True)
    assert "isn't built" in body
    assert "npm run build" in body


def test_serves_index_html_at_root(tmp_path: Path) -> None:
    frontend_dir = tmp_path / "frontend"
    frontend_dir.mkdir()
    (frontend_dir / "index.html").write_text("<html>HELLO INDEX</html>")
    app = _build_app(tmp_path, frontend_dir)
    client = app.test_client()

    response = client.get("/")

    assert response.status_code == 200
    assert "HELLO INDEX" in response.get_data(as_text=True)


def test_falls_back_to_index_html_for_a_client_side_route(tmp_path: Path) -> None:
    frontend_dir = tmp_path / "frontend"
    frontend_dir.mkdir()
    (frontend_dir / "index.html").write_text("<html>HELLO INDEX</html>")
    app = _build_app(tmp_path, frontend_dir)
    client = app.test_client()

    # Angular's router owns this path client-side; the server must still
    # return the SPA shell so a bookmarked deep link works.
    response = client.get("/work-items/some-id")

    assert response.status_code == 200
    assert "HELLO INDEX" in response.get_data(as_text=True)


def test_serves_an_actual_static_asset_instead_of_the_index_fallback(tmp_path: Path) -> None:
    frontend_dir = tmp_path / "frontend"
    frontend_dir.mkdir()
    (frontend_dir / "index.html").write_text("<html>HELLO INDEX</html>")
    (frontend_dir / "main.js").write_text("console.log('the real bundle');")
    app = _build_app(tmp_path, frontend_dir)
    client = app.test_client()

    response = client.get("/main.js")

    assert response.status_code == 200
    assert "the real bundle" in response.get_data(as_text=True)


def test_unknown_api_path_still_404s_as_json(tmp_path: Path) -> None:
    frontend_dir = tmp_path / "frontend"
    frontend_dir.mkdir()
    (frontend_dir / "index.html").write_text("<html>HELLO INDEX</html>")
    app = _build_app(tmp_path, frontend_dir)
    client = app.test_client()

    response = client.get("/api/does-not-exist")

    assert response.status_code == 404
    assert response.content_type.startswith("application/json")
    assert "error" in response.get_json()
