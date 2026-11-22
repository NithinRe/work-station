"""Work Station Flask application factory.

`create_app(database_path=...)` lets tests point at a temp SQLite file instead of
the real one under Application Support (see app/config.py). The optional
keyword arguments below exist for the same reason: tests need temp
directories and no 24h background thread, while `wsgi.py` wants the real
defaults with everything turned on.
"""

from __future__ import annotations

import logging
import os
from pathlib import Path

from flask import Flask, Response

from app.artifacts import artifacts_bp
from app.backups import backup_now, start_daily_backup_thread
from app.config import resolve_backup_dir, resolve_database_path
from app.db import close_db, init_db_schema
from app.errors import register_error_handlers
from app.events import events_bp
from app.frontend import register_frontend_routes, resolve_frontend_dir
from app.system import system_bp
from app.work_items import work_items_bp

logger = logging.getLogger("work_station")

# Flask's own app.logger defaults to WARNING when nothing else configures logging,
# which would silently swallow the startup line below. This app has no other
# logging setup (no config framework — D1/D2 keep it to a laptop-only tool), so
# create_app is responsible for making sure "work_station" logs are actually seen.
if not logger.handlers:
    _handler = logging.StreamHandler()
    _handler.setFormatter(logging.Formatter("%(asctime)s %(levelname)s %(name)s: %(message)s"))
    logger.addHandler(_handler)
logger.setLevel(logging.INFO)


def create_app(
    database_path: str | Path | None = None,
    *,
    backup_dir: str | Path | None = None,
    frontend_dir: str | Path | None = None,
    start_daily_backups: bool = True,
) -> Flask:
    # static_folder=None: app/frontend.py serves the Angular build itself, so
    # Flask's own default /static/<path> route (pointing at a nonexistent
    # backend/app/static/) would only be a second, unused route to reason about.
    app = Flask(__name__, static_folder=None)

    # D51 follow-up (DNS rebinding): only requests whose Host header is one of
    # these are served. Verified against installed Flask 3.1.3 (flask/app.py
    # create_url_adapter): an untrusted Host raises werkzeug's SecurityError,
    # a subclass of BadRequest, which the HTTPException handler below already
    # turns into a JSON 400 — no separate handler is needed for it.
    app.config["TRUSTED_HOSTS"] = ["127.0.0.1", "localhost"]

    # Security review follow-up: the database and its backups hold work details, so
    # every file and folder this process creates is readable by this macOS user only
    # (0600 files, 0700 folders). A umask covers SQLite's own journal files too,
    # which a chmod after connect() would miss.
    os.umask(0o077)

    db_path = resolve_database_path(database_path)
    db_path.parent.mkdir(parents=True, exist_ok=True)
    app.config["DATABASE_PATH"] = str(db_path)

    resolved_backup_dir = resolve_backup_dir(backup_dir)
    app.config["BACKUP_DIR"] = str(resolved_backup_dir)
    _restrict_existing_permissions(db_path, resolved_backup_dir)

    schema_version = init_db_schema(app.config["DATABASE_PATH"], backup_dir=resolved_backup_dir)
    logger.info("Work Station database ready at %s (schema version %s)", db_path, schema_version)

    # D46: one backup after migrations succeed, whether or not any actually ran.
    backup_now(db_path, resolved_backup_dir, label="startup")
    if start_daily_backups:
        start_daily_backup_thread(db_path, resolved_backup_dir)

    app.teardown_appcontext(close_db)
    register_error_handlers(app)
    app.after_request(_add_security_headers)

    app.register_blueprint(work_items_bp)
    app.register_blueprint(events_bp)
    app.register_blueprint(artifacts_bp)
    app.register_blueprint(system_bp)

    # Registered last: this catch-all only matches paths no blueprint above
    # already claimed (Werkzeug ranks static route segments like /api/... ahead
    # of the <path:path> converter regardless of registration order, but it's
    # kept last here too so that ordering reads the same as it resolves).
    register_frontend_routes(app, resolve_frontend_dir(frontend_dir))

    return app


def _restrict_existing_permissions(db_path: Path, backup_dir: Path) -> None:
    """Tightens files created before the umask above existed (e.g. by an older version).

    Only the database file and the app's own backup folder are touched, never the
    folder the database sits in: WORK_STATION_DB_PATH may point into a shared folder.
    """
    if backup_dir.is_dir():
        backup_dir.chmod(0o700)
    candidates = [db_path, *backup_dir.glob("*.db")] if backup_dir.is_dir() else [db_path]
    for file in candidates:
        if file.is_file():
            file.chmod(0o600)


def _add_security_headers(response: Response) -> Response:
    # Cheap defense in depth from the security review: stop browsers guessing
    # content types and stop other sites framing the app.
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    return response
