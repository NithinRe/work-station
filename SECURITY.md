# Security

## What this app is built for

Work Station is a single-user app that runs on your own computer. It has
**no login**. It is safe only because nothing outside that computer can reach it:

- The server listens on `127.0.0.1` only (`backend/wsgi.py`), so other
  machines on your network cannot connect.
- Requests must name `127.0.0.1` or `localhost` as the host
  (`TRUSTED_HOSTS` in `backend/app/__init__.py`). This blocks a malicious
  web page from reaching the app through DNS rebinding.
- On macOS, the database and backups are created readable by your user
  account only (files `0600`, folders `0700`). On Windows those permission
  bits have no effect; keep the data in a folder only your account can read,
  such as one under `%LOCALAPPDATA%` (see the README).

## Do not expose it to a network

Do not change the host to `0.0.0.0`, put the app behind a reverse proxy or
tunnel, or forward its port. Anyone who can reach the app can read, change
and delete every work item, with no password. Multi-user or remote access
is out of scope for this project.

Do not run it with `WORK_STATION_DEV_SERVER` set except while developing:
that starts Flask's debug server, which is not meant for everyday use.

## Reporting a vulnerability

Please report security problems privately through GitHub:
**Security → Report a vulnerability** on this repository. Do not open a
public issue. Include what you found, the steps to reproduce it, and the
version (shown in Settings → About).

This is a personal project maintained in spare time, so there is no fixed
response time. Fixes go into the latest version only; older versions are
not patched.
