# Work Station

A personal work-tracking app: Flask + SQLite backend, Angular frontend, running
only on `127.0.0.1` on your own computer (macOS or Windows). See
`backend/README.md` for backend setup, running the
server by hand, and the test/lint commands.

## Requirements

| Tool    | Version                              |
|---------|--------------------------------------|
| Python  | 3.11 or newer                        |
| Node.js | 22 (see `.nvmrc`; npm comes with it) |
| Git     | any recent version                   |

## Install on macOS

```bash
git clone https://github.com/NithinRe/work-station.git
cd work-station

# Backend: virtual environment + pinned dependencies
cd backend
python3 -m venv .venv
./.venv/bin/pip install --upgrade pip
./.venv/bin/pip install -r requirements-dev.txt

# Frontend: install packages and build the app the backend serves
cd ../frontend
nvm use            # or install Node 22 another way
npm ci
npm run build

# Start it once by hand to check it works, then stop it with Ctrl-C
cd ../backend
./.venv/bin/python wsgi.py
```

Open **http://127.0.0.1:5050/**. Your data is stored in
`~/Library/Application Support/WorkStation/`, outside the repository.

To have the app start automatically every time you log in, run
`ops/install.sh` (see "Running it every day" below).

## Install on Windows

Run these in **PowerShell**. Install Python 3.11+ from python.org (tick
"Add python.exe to PATH") and Node.js 22 from nodejs.org first.

```powershell
git clone https://github.com/NithinRe/work-station.git
cd work-station

# Backend: virtual environment + pinned dependencies
cd backend
py -3 -m venv .venv
.\.venv\Scripts\python -m pip install --upgrade pip
.\.venv\Scripts\pip install -r requirements-dev.txt

# Frontend: install packages and build the app the backend serves
cd ..\frontend
npm ci
npm run build
```

Start the app:

```powershell
cd ..\backend
.\.venv\Scripts\python wsgi.py
```

Open **http://127.0.0.1:5050/** and leave the window running while you use
the app. Stop it with Ctrl-C. Your data is stored in
`%LOCALAPPDATA%\WorkStation\` (usually `C:\Users\<you>\AppData\Local\WorkStation\`),
outside the repository. To keep it somewhere else, set `WORK_STATION_DB_PATH`
and `WORK_STATION_BACKUP_DIR`.

Run the backend tests with `.\.venv\Scripts\pytest -q`.

The `ops/` scripts are macOS-only (they manage a LaunchAgent). On Windows,
to start the app automatically at log-in, create a Task Scheduler task with
the trigger "At log on" that runs
`<repo>\backend\.venv\Scripts\pythonw.exe` with the argument `wsgi.py`
and "Start in" set to `<repo>\backend`.

**Updating on Windows:** after pulling new code, rebuild the frontend
(`npm ci` and `npm run build` in `frontend`), run the backend tests, then
restart `wsgi.py`.

## Running it every day (macOS)

You never start this app by hand. A per-user LaunchAgent (`ops/`) starts it
automatically when you log in and restarts it if it ever crashes — the same
"always on" pattern as a real deployment, sized down for one laptop and one
user.

**Install it (one-time, after cloning or moving the repo):**

```bash
ops/install.sh
```

This checks that the backend virtualenv and frontend build exist and that
port 5050 is free, installs `~/Library/LaunchAgents/com.workstation.app.plist`,
loads it into launchd, and waits for the app to answer before printing the
URL: **http://127.0.0.1:5050/**. Safe to re-run any time — it always
reinstalls cleanly.

**Check on it:**

```bash
ops/status.sh
```

Shows whether the agent is loaded, whether the app is answering, the last
20 lines of its logs, and the newest backup.

**After changing code:**

```bash
ops/update.sh
```

Rebuilds the frontend, runs the backend tests, and only restarts the
running app if both succeed. If either fails, the currently running
version keeps serving — a broken change never takes down the app you use
every day.

**Stop it from starting automatically:**

```bash
ops/uninstall.sh
```

Removes the LaunchAgent only. Your data and backups
(`~/Library/Application Support/WorkStation/`) are never touched.

**Roll back a bad update:** `ops/update.sh` already refuses to restart the
app on a failed build or failed tests, so the common case doesn't need a
rollback at all. If a *deployed* version still misbehaves, use `git` to go
back to the last known-good commit, then run `ops/update.sh` again to
rebuild and restart on that commit. To restore data instead of code, see
"To restore a backup" in `backend/README.md`.

**Logs:** `~/Library/Logs/WorkStation/stdout.log` and `stderr.log`.
Waitress logs very little in normal use, so `ops/install.sh` and
`ops/update.sh` simply truncate either file if it ever grows past 5 MB,
right before the app restarts — no separate log-rotation daemon needed for
one process on one laptop.

## Data model

Three tables in one SQLite file (`backend/migrations/001_create_tables.sql`).
A work item has a history of events and a list of linked files or pages.

```mermaid
erDiagram
    WORK_ITEMS ||--o{ WORK_EVENTS : "has history"
    WORK_ITEMS ||--o{ ARTIFACTS : "links to"

    WORK_ITEMS {
        TEXT work_item_id PK
        TEXT title
        TEXT work_type
        TEXT requester
        TEXT current_understanding
        TEXT status "Active, Waiting, Paused, Done or Cancelled"
        INTEGER priority
        TEXT next_action "optional"
        TEXT due_date
        TEXT created_at
        TEXT updated_at
    }
    WORK_EVENTS {
        TEXT event_id PK
        TEXT work_item_id FK
        TEXT event_type
        TEXT summary
        TEXT reason "optional"
        TEXT git_commit "optional"
        TEXT event_at
    }
    ARTIFACTS {
        TEXT artifact_id PK
        TEXT work_item_id FK
        TEXT file_name
        TEXT link
        TEXT description "optional"
        TEXT created_at
    }
```

Times are stored as UTC text such as `2026-09-25T14:30:00Z`; `due_date` is a plain
`YYYY-MM-DD` date.

## Roadmap

**Planned: an MCP server.** [MCP](https://modelcontextprotocol.io) (Model
Context Protocol) is an open standard that lets AI assistants such as Claude
use local tools. A Work Station MCP server would let your assistant read and
update your work items, for example "what am I waiting on?" or "log that the
vendor replied". It is not built yet. The plan is for it to:

- run on your own computer and talk to the app on `127.0.0.1`, like the app
  itself, so it adds no network access (see [SECURITY.md](SECURITY.md));
- start read-only, with any change to your data added later and shown to you
  before it is made.

Note that whatever the assistant reads is sent to its AI provider. If you track
work for an employer, check their policy on AI tools before turning it on.

## Security

The app has no login and must only ever run on your own computer. Read
[SECURITY.md](SECURITY.md) before changing how it is served, and to report
a vulnerability.

## License

[MIT](LICENSE). Third-party packages and fonts keep their own licenses;
see [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
