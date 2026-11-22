"""GET /api/work-items — search, filters and sort order (D13, D21, D44, D51)."""

from __future__ import annotations

from datetime import date, timedelta

from flask import Flask
from flask.testing import FlaskClient

from app.db import get_db
from tests.conftest import make_work_item

YESTERDAY = (date.today() - timedelta(days=1)).isoformat()
TOMORROW = (date.today() + timedelta(days=1)).isoformat()


def _done(client: FlaskClient, item_id: str) -> None:
    response = client.post(f"/api/work-items/{item_id}/done", json={})
    assert response.status_code == 200, response.get_json()


def _cancel(client: FlaskClient, item_id: str, reason: str = "not needed") -> None:
    response = client.post(f"/api/work-items/{item_id}/cancel", json={"reason": reason})
    assert response.status_code == 200, response.get_json()


def _pause(client: FlaskClient, item_id: str, reason: str = "waiting") -> None:
    response = client.post(
        f"/api/work-items/{item_id}/updates",
        json={"event_type": "Pause", "summary": "Pausing", "reason": reason},
    )
    assert response.status_code == 201, response.get_json()


def test_list_returns_empty_when_no_items(client: FlaskClient) -> None:
    response = client.get("/api/work-items")
    assert response.status_code == 200
    assert response.get_json() == []


def test_list_sorts_open_items_before_done_before_cancelled(client: FlaskClient) -> None:
    cancelled = make_work_item(client, title="C item", due_date="2026-10-01")
    _cancel(client, cancelled["work_item_id"])
    done = make_work_item(client, title="B item", due_date="2026-10-01")
    _done(client, done["work_item_id"])
    make_work_item(client, title="A item", due_date="2026-10-01")

    titles = [item["title"] for item in client.get("/api/work-items").get_json()]
    assert titles == ["A item", "B item", "C item"]


def test_list_sorts_by_priority_then_due_date_within_group(client: FlaskClient) -> None:
    make_work_item(client, title="Low, soon", priority=3, due_date="2026-10-01")
    make_work_item(client, title="High, later", priority=1, due_date="2026-12-01")
    make_work_item(client, title="High, sooner", priority=1, due_date="2026-11-01")

    titles = [item["title"] for item in client.get("/api/work-items").get_json()]
    assert titles == ["High, sooner", "High, later", "Low, soon"]


def test_list_sorts_paused_after_active_and_waiting_at_the_same_priority(
    client: FlaskClient,
) -> None:
    paused = make_work_item(client, title="Paused, priority 1", priority=1, due_date="2026-10-01")
    _pause(client, paused["work_item_id"])
    make_work_item(client, title="Active, priority 1", priority=1, due_date="2026-12-01")

    titles = [item["title"] for item in client.get("/api/work-items").get_json()]
    assert titles == ["Active, priority 1", "Paused, priority 1"]


def test_list_sorts_paused_by_due_date_among_other_paused_items(client: FlaskClient) -> None:
    later = make_work_item(client, title="Paused, later", priority=1, due_date="2026-12-01")
    _pause(client, later["work_item_id"])
    sooner = make_work_item(client, title="Paused, sooner", priority=1, due_date="2026-11-01")
    _pause(client, sooner["work_item_id"])

    titles = [item["title"] for item in client.get("/api/work-items").get_json()]
    assert titles == ["Paused, sooner", "Paused, later"]


def _force_updated_at(app: Flask, work_item_id: str, updated_at: str) -> None:
    # updated_at has second resolution, so two writes made back-to-back in a
    # test can land in the same second — set it directly to make the newest-
    # first ordering test deterministic instead of timing-dependent.
    with app.app_context():
        conn = get_db()
        conn.execute(
            "UPDATE work_items SET updated_at = ? WHERE work_item_id = ?",
            (updated_at, work_item_id),
        )
        conn.commit()


def test_list_sorts_done_by_updated_at_newest_first(client: FlaskClient, app: Flask) -> None:
    older = make_work_item(client, title="Done first", due_date="2026-12-01")
    newer = make_work_item(client, title="Done second", due_date="2026-10-01")
    _done(client, older["work_item_id"])
    _done(client, newer["work_item_id"])
    _force_updated_at(app, older["work_item_id"], "2026-01-01T00:00:00Z")
    _force_updated_at(app, newer["work_item_id"], "2026-06-01T00:00:00Z")

    titles = [item["title"] for item in client.get("/api/work-items").get_json()]
    # Newest closed on top, regardless of due_date (D51).
    assert titles == ["Done second", "Done first"]


def test_list_sorts_cancelled_by_updated_at_newest_first(client: FlaskClient, app: Flask) -> None:
    older = make_work_item(client, title="Cancelled first", due_date="2026-12-01")
    newer = make_work_item(client, title="Cancelled second", due_date="2026-10-01")
    _cancel(client, older["work_item_id"])
    _cancel(client, newer["work_item_id"])
    _force_updated_at(app, older["work_item_id"], "2026-01-01T00:00:00Z")
    _force_updated_at(app, newer["work_item_id"], "2026-06-01T00:00:00Z")

    titles = [item["title"] for item in client.get("/api/work-items").get_json()]
    assert titles == ["Cancelled second", "Cancelled first"]


def test_list_filters_by_status(client: FlaskClient) -> None:
    active = make_work_item(client, title="Active item")
    waiting = make_work_item(client, title="Waiting item", status="Waiting")

    response = client.get("/api/work-items?status=Waiting")
    ids = [item["work_item_id"] for item in response.get_json()]
    assert ids == [waiting["work_item_id"]]
    assert active["work_item_id"] not in ids


def test_list_rejects_invalid_status_filter(client: FlaskClient) -> None:
    response = client.get("/api/work-items?status=Bogus")
    assert response.status_code == 400


def test_list_filters_by_work_type(client: FlaskClient) -> None:
    make_work_item(client, title="A project", work_type="Project")
    research = make_work_item(client, title="A research item", work_type="Research")

    response = client.get("/api/work-items?work_type=Research")
    ids = [item["work_item_id"] for item in response.get_json()]
    assert ids == [research["work_item_id"]]


def test_list_filters_by_priority(client: FlaskClient) -> None:
    make_work_item(client, title="Medium", priority=2)
    high = make_work_item(client, title="High", priority=1)

    response = client.get("/api/work-items?priority=1")
    ids = [item["work_item_id"] for item in response.get_json()]
    assert ids == [high["work_item_id"]]


def test_list_rejects_out_of_range_priority_filter(client: FlaskClient) -> None:
    response = client.get("/api/work-items?priority=9")
    assert response.status_code == 400


def test_list_filters_overdue_only(client: FlaskClient) -> None:
    overdue = make_work_item(client, title="Overdue", due_date=YESTERDAY)
    make_work_item(client, title="Not overdue", due_date=TOMORROW)

    response = client.get("/api/work-items?overdue=true")
    ids = [item["work_item_id"] for item in response.get_json()]
    assert ids == [overdue["work_item_id"]]


def test_list_overdue_excludes_paused_items_past_due_date(client: FlaskClient) -> None:
    item = make_work_item(client, title="Paused but late", due_date=YESTERDAY)
    _pause(client, item["work_item_id"])

    response = client.get("/api/work-items?overdue=true")
    assert response.get_json() == []


def test_list_overdue_excludes_done_items_past_due_date(client: FlaskClient) -> None:
    done = make_work_item(client, title="Done but late", due_date=YESTERDAY)
    _done(client, done["work_item_id"])

    response = client.get("/api/work-items?overdue=true")
    assert response.get_json() == []


def test_list_marks_is_overdue_true_for_open_past_due_item(client: FlaskClient) -> None:
    make_work_item(client, title="Overdue", due_date=YESTERDAY)
    body = client.get("/api/work-items").get_json()[0]
    assert body["is_overdue"] is True


def test_list_marks_is_overdue_false_for_paused_past_due_item(client: FlaskClient) -> None:
    # D44: a deliberate pause is never overdue, even though Paused is still open.
    item = make_work_item(client, title="Paused but late", due_date=YESTERDAY)
    _pause(client, item["work_item_id"])
    body = client.get("/api/work-items").get_json()[0]
    assert body["is_overdue"] is False


def test_list_marks_is_overdue_false_for_done_past_due_item(client: FlaskClient) -> None:
    item = make_work_item(client, title="Done but late", due_date=YESTERDAY)
    _done(client, item["work_item_id"])
    body = client.get("/api/work-items").get_json()[0]
    assert body["is_overdue"] is False


def test_list_search_matches_title_case_insensitive(client: FlaskClient) -> None:
    make_work_item(client, title="Riverside Retrofit")
    make_work_item(client, title="Something else")

    response = client.get("/api/work-items?search=riverside")
    titles = [item["title"] for item in response.get_json()]
    assert titles == ["Riverside Retrofit"]


def test_list_search_matches_requester(client: FlaskClient) -> None:
    make_work_item(client, title="Item one", requester="Energy dept")
    make_work_item(client, title="Item two", requester="Sales lead")

    response = client.get("/api/work-items?search=energy")
    titles = [item["title"] for item in response.get_json()]
    assert titles == ["Item one"]


def test_list_search_matches_current_understanding(client: FlaskClient) -> None:
    make_work_item(client, title="Item one", current_understanding="Needs a market sizing study")
    make_work_item(client, title="Item two", current_understanding="Needs vendor testing")

    response = client.get("/api/work-items?search=market sizing")
    titles = [item["title"] for item in response.get_json()]
    assert titles == ["Item one"]


def test_list_search_matches_next_action(client: FlaskClient) -> None:
    make_work_item(client, title="Item one", next_action="Clean the August bills")
    make_work_item(client, title="Item two", next_action="Schedule kickoff call")

    response = client.get("/api/work-items?search=august")
    titles = [item["title"] for item in response.get_json()]
    assert titles == ["Item one"]


def test_list_search_combines_with_status_filter(client: FlaskClient) -> None:
    match_active = make_work_item(client, title="Vendor deal", status="Active")
    match_waiting = make_work_item(client, title="Vendor contract", status="Waiting")

    response = client.get("/api/work-items?search=vendor&status=Waiting")
    ids = [item["work_item_id"] for item in response.get_json()]
    assert ids == [match_waiting["work_item_id"]]
    assert match_active["work_item_id"] not in ids
