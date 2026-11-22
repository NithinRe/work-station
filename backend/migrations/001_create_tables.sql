-- STRICT makes SQLite reject a value of the wrong type (e.g. text in priority).
-- Without it, SQLite silently stores whatever it is given.

CREATE TABLE work_items (
    work_item_id          TEXT PRIMARY KEY,
    title                 TEXT NOT NULL CHECK (length(trim(title)) > 0),
    work_type             TEXT NOT NULL CHECK (work_type IN (
                              'Project', 'Program management', 'Data processing',
                              'Ad-hoc request', 'Research', 'Prototype', 'Support')),
    requester             TEXT NOT NULL CHECK (length(trim(requester)) > 0),
    current_understanding TEXT NOT NULL CHECK (length(trim(current_understanding)) > 0),
    status                TEXT NOT NULL DEFAULT 'Active' CHECK (status IN (
                              'Active', 'Waiting', 'Paused', 'Done', 'Cancelled')),
    priority              INTEGER NOT NULL DEFAULT 2 CHECK (priority IN (1, 2, 3)),
    next_action           TEXT,
    due_date              TEXT NOT NULL CHECK (date(due_date, '+0 days') IS due_date),  -- real YYYY-MM-DD date. '+0 days' turns Feb 30 into Mar 2 so it fails; IS (not =) makes a garbage date (NULL) fail too
    created_at            TEXT NOT NULL,
    updated_at            TEXT NOT NULL,
    -- An open item must always say what happens next.
    CHECK (status IN ('Done', 'Cancelled') OR next_action IS NOT NULL)
) STRICT;

CREATE TABLE work_events (
    event_id      TEXT PRIMARY KEY,
    work_item_id  TEXT NOT NULL REFERENCES work_items (work_item_id) ON DELETE CASCADE,
    event_type    TEXT NOT NULL CHECK (event_type IN (
                      'Discovery', 'Update', 'Decision', 'Pause', 'Resume')),
    summary       TEXT NOT NULL CHECK (length(trim(summary)) > 0),
    reason        TEXT,
    git_commit    TEXT,
    event_at      TEXT NOT NULL,
    -- Every pause and resume must say why (D30).
    CHECK (event_type NOT IN ('Pause', 'Resume') OR length(trim(coalesce(reason, ''))) > 0)
) STRICT;

CREATE TABLE artifacts (
    artifact_id   TEXT PRIMARY KEY,
    work_item_id  TEXT NOT NULL REFERENCES work_items (work_item_id) ON DELETE CASCADE,
    file_name     TEXT NOT NULL CHECK (length(trim(file_name)) > 0),
    link          TEXT NOT NULL CHECK (length(trim(link)) > 0),
    description   TEXT,
    created_at    TEXT NOT NULL
) STRICT;

-- The detail view loads one item's history, newest first.
CREATE INDEX idx_work_events_item_time ON work_events (work_item_id, event_at);
-- The detail view loads one item's artifacts.
CREATE INDEX idx_artifacts_item ON artifacts (work_item_id);
