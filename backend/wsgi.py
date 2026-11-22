"""Entry point for running the server locally.

Binds to 127.0.0.1 only (this app has no auth — D1/D2, laptop-only tool).
Runs under Waitress (D49: production-grade WSGI server, not Flask's dev
server) by default. For debugging with the reloader and interactive
tracebacks, set WORK_STATION_DEV_SERVER=1 to fall back to `app.run(...)`.

Run with: python wsgi.py
"""

from __future__ import annotations

import os

from waitress import serve

from app import create_app

# Not 5000: macOS AirPlay Receiver listens on port 5000 and answers requests
# meant for this app with 403s. WORK_STATION_PORT lets the end-to-end tests run a
# second, throwaway instance without touching the one you use every day.
PORT = int(os.environ.get("WORK_STATION_PORT", "5050"))

app = create_app()

if __name__ == "__main__":
    if os.environ.get("WORK_STATION_DEV_SERVER"):
        app.run(host="127.0.0.1", port=PORT, debug=True)
    else:
        serve(app, host="127.0.0.1", port=PORT)
