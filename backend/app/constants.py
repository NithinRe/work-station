"""Allowed-value sets that mirror the CHECK constraints in migrations/001_create_tables.sql.

Kept here as the single source of truth for app-level validation (D18: the database
is the second lock, the app validates first so mistakes come back as a clear 400
instead of a raw SQLite error).
"""

WORK_TYPES = {
    "Project",
    "Program management",
    "Data processing",
    "Ad-hoc request",
    "Research",
    "Prototype",
    "Support",
}

STATUSES = {"Active", "Waiting", "Paused", "Done", "Cancelled"}

# Open = still being worked. Used for sorting (D13) and next_action requirement (D23).
OPEN_STATUSES = {"Active", "Waiting", "Paused"}

# Statuses that can go overdue. Paused is deliberately excluded (D44: a chosen
# pause is not lateness), even though it's still an open status.
OVERDUE_ELIGIBLE_STATUSES = {"Active", "Waiting"}

CLOSED_STATUSES = {"Done", "Cancelled"}

# A new item may only start in one of these (D9): never Paused, Done or Cancelled.
CREATABLE_STATUSES = {"Active", "Waiting"}

PRIORITIES = {1, 2, 3}

EVENT_TYPES = {"Discovery", "Update", "Decision", "Pause", "Resume"}

# Event types whose status side effect on the work item (D10).
STATUS_CHANGING_EVENTS = {"Pause", "Resume"}
