# Work Station backend

Flask + plain `sqlite3` API for the personal work-tracking app (D24: no ORM), plus
the built Angular app served from the same origin. Runs only on `127.0.0.1` —
there is no login, because this app only ever runs on your own laptop (D1, D2).

## Setup

```bash
cd backend
python3 -m venv .venv
./.venv/bin/pip install --upgrade pip
./.venv/bin/pip install -r requirements-dev.txt
```

`requirements.txt` holds the runtime dependencies (Flask, Waitress);
`requirements-dev.txt` adds the test, lint and audit tools on top of it.

`pyproject.toml` records the same pinned versions (under `[project.dependencies]`
and `[project.optional-dependencies].dev`) as the source of truth and holds the
Ruff/mypy/pytest tool config — this project isn't packaged for distribution, so
there's no `pip install -e .` step.

## Run the server

```bash
./.venv/bin/python wsgi.py
```

Serves both the API and the built Angular app on `http://127.0.0.1:5050`
under [Waitress](https://docs.pylonsproject.org/projects/waitress/) (D49 —
production-grade WSGI server, not Flask's dev server). On first run it
creates the database and applies every migration in `backend/migrations/`
(currently just `001_create_tables.sql`). The startup log line says which
database file it opened and which schema version it's at.

For debugging with Flask's dev server (auto-reload, interactive tracebacks)
instead of Waitress:

```bash
WORK_STATION_DEV_SERVER=1 ./.venv/bin/python wsgi.py
```

### Where your data lives

By default the database is at
`~/Library/Application Support/WorkStation/work_station.db` — outside the git
checkout, so it survives a `git clean` or reinstalling the backend code.
Override it (e.g. for a one-off experiment) with `WORK_STATION_DB_PATH`:

```bash
WORK_STATION_DB_PATH=/tmp/scratch.db ./.venv/bin/python wsgi.py
```

### Backups (D46)

A copy of the database is written to
`~/Library/Application Support/WorkStation/backups/` (override with
`WORK_STATION_BACKUP_DIR`):

- once at startup, after migrations succeed,
- once right before applying any pending migration,
- and once every 24 hours while the server keeps running.

The newest 14 backups are kept; older ones are deleted automatically. A
backup failure is logged loudly but never stops the app.

**To restore a backup:** stop the server, copy the backup file over
`work_station.db` (replacing it), then start the server again.

```bash
# stop the server first (Ctrl-C, or however it was started)
cp "~/Library/Application Support/WorkStation/backups/work_station_<timestamp>_<label>.db" \
   "~/Library/Application Support/WorkStation/work_station.db"
./.venv/bin/python wsgi.py
```

### Serving the frontend

The backend serves the Angular build from `../frontend/dist/work-station/browser`
(override with `WORK_STATION_FRONTEND_DIR`). Build it first:

```bash
cd ../frontend
npm install
npm run build
```

If the build folder is missing, `/` shows a short page explaining that instead
of a confusing error. Any `/api/...` path that doesn't match a real route
still 404s as JSON, not the frontend's SPA fallback.

## Run the tests

```bash
./.venv/bin/pytest -v
```

Each test uses its own temp-file SQLite database and temp backup directory
(see `tests/conftest.py`), so tests never touch your real database or backups
and can run in any order.

## Lint, format and type-check

```bash
./.venv/bin/ruff format .      # auto-formats
./.venv/bin/ruff check .       # lint
./.venv/bin/mypy .             # strict type check
./.venv/bin/pip-audit          # dependency vulnerability scan
```

All four are expected to pass with zero errors before committing.

## Project layout

```
backend/
  app/
    __init__.py      # create_app(database_path=...) — the Flask app factory
    config.py         # resolves the database and backup paths (arg > env var > default)
    db.py              # sqlite3 connection helper + atomic numbered-migration runner
    backups.py           # sqlite3 .backup() copies: startup, pre-migration, daily
    frontend.py            # serves the built Angular app + SPA fallback
    constants.py             # allowed-value sets, mirrors the CHECK constraints
    ids.py                    # uuid4 IDs, ISO 8601 UTC timestamps, local "today"
    validation.py               # shared request-body validators (incl. event_at parsing)
    errors.py                    # custom exceptions + JSON error handlers
    lookups.py                     # fetch-or-404 helpers shared across routes
    work_items.py                   # work-item routes + Update/Done/Cancel/Reopen (D41)
    events.py                        # PATCH /api/events/<id> + the Pause/Resume state machine
    artifacts.py                      # artifact routes
  migrations/
    001_create_tables.sql   # approved schema (docs/data-model.md, D25) — verbatim
  tests/                        # pytest, one behavior per test (see backend-tests.md)
  instance/                       # unused since v2 (database moved to Application Support)
  wsgi.py                           # `python wsgi.py` to run the Waitress server
  pyproject.toml                     # pinned dependency versions, tool config
```

## Design notes

- **No ORM, no repository/service layers.** D24 chose plain `sqlite3` with
  parameterized SQL; each resource (work items, events, artifacts) is one
  module of functions, not a class hierarchy — there's one process, one
  database file, and no second implementation to justify an abstraction layer
  (KISS/YAGNI).
- **Two locks on allowed values** (D18): the app validates first, so a bad
  request comes back as a clear `{"error": "..."}` naming the field; the
  database's CHECK constraints in `migrations/001_create_tables.sql` are the
  second lock, in case something ever writes to this database without going
  through the API. If a CHECK ever fires, `app/errors.py::translate_integrity_error`
  turns the raw SQLite message into the same kind of plain-English 400
  instead of a 500 — and never echoes the raw SQLite text, even for a
  constraint it doesn't specifically recognize.
- **Status changes and their event are one transaction.** Update, Mark done,
  Cancel and Reopen (all in `app/work_items.py`) each write the status change
  and its event row in a single `sqlite3` transaction, so the `status` column
  and the event history can never disagree (D10). Edit (`PATCH`) no longer
  touches status at all (D41) — it's a 400 if you try.
- **Every successful write bumps the work item's `updated_at`,** including
  editing an event or an artifact, not just the item itself (D51).
- **Migrations are atomic.** Each migration script runs wrapped in its own
  `BEGIN`/`COMMIT`, with the `PRAGMA user_version` bump inside that same
  transaction — a migration that fails partway rolls back cleanly, leaving
  both the schema and the version exactly as they were (see
  `app/db.py::_apply_migration` and the test that deliberately breaks a
  migration).
- **Host header allowlist** (`app.config["TRUSTED_HOSTS"]`) rejects any
  request whose Host isn't `127.0.0.1` or `localhost`, closing off DNS
  rebinding from a malicious page open in the same browser.
