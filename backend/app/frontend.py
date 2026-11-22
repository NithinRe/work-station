"""Serves the built Angular app from the same origin as the API (D1: this is a
laptop-only tool, one server for both the UI and the API — no CORS needed).

Any GET path that isn't under /api/ either returns a static file from the
build (JS/CSS/assets) or falls back to index.html, so Angular's client-side
router can handle deep links like /work-items/<id> directly. If the build
folder hasn't been created yet, every such path returns a short explanation
instead of a confusing 404.
"""

from __future__ import annotations

import os
from pathlib import Path

from flask import Flask, Response, abort, send_from_directory
from flask.typing import ResponseReturnValue

BACKEND_DIR = Path(__file__).resolve().parent.parent
DEFAULT_FRONTEND_DIR = BACKEND_DIR.parent / "frontend" / "dist" / "work-station" / "browser"
FRONTEND_DIR_ENV_VAR = "WORK_STATION_FRONTEND_DIR"

_NOT_BUILT_HTML = """\
<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8"><title>Work Station</title></head>
<body style="font-family: sans-serif; max-width: 40em; margin: 4em auto; line-height: 1.5;">
<h1>The Work Station UI isn't built yet</h1>
<p>The API is running, but no Angular build was found. Build it with:</p>
<pre>cd frontend
npm install
npm run build</pre>
<p>Then restart the backend, or set <code>WORK_STATION_FRONTEND_DIR</code> to point at
an existing build.</p>
</body>
</html>
"""


def resolve_frontend_dir(frontend_dir: str | Path | None = None) -> Path:
    """Explicit argument (tests pass a temp dir) > env var > default build location."""
    if frontend_dir is not None:
        return Path(frontend_dir)
    env_dir = os.environ.get(FRONTEND_DIR_ENV_VAR)
    return Path(env_dir) if env_dir else DEFAULT_FRONTEND_DIR


def register_frontend_routes(app: Flask, frontend_dir: Path) -> None:
    @app.route("/", defaults={"path": ""})
    @app.route("/<path:path>")
    def serve_frontend(path: str) -> ResponseReturnValue:
        # Every real API route is already claimed by a blueprint above this
        # catch-all; anything still reaching here under /api/ is genuinely
        # unmatched and must 404 as JSON, not fall through to the SPA shell.
        if path == "api" or path.startswith("api/"):
            abort(404)

        index_file = frontend_dir / "index.html"
        if not index_file.is_file():
            return Response(_NOT_BUILT_HTML, mimetype="text/html")

        if path and (frontend_dir / path).is_file():
            return send_from_directory(frontend_dir, path)
        return send_from_directory(frontend_dir, "index.html")
