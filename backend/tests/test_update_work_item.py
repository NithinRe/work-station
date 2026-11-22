"""PATCH /api/work-items/<id> — Edit (D41). v2: status is no longer editable
here at all (Update, Mark done, Cancel, Reopen own that now — see
test_updates.py and test_status_transitions.py). D14's priority/due-date
change-reason event and D23's next_action rule stay."""

from __future__ import annotations

from typing import Any, cast

from flask.testing import FlaskClient

from tests.conftest import make_work_item


def _events(client: FlaskClient, item_id: str) -> list[dict[str, Any]]:
    body = client.get(f"/api/work-items/{item_id}").get_json()
    return cast(list[dict[str, Any]], body["events"])


def _pause(client: FlaskClient, item_id: str, reason: str = "waiting on vendor") -> None:
    response = client.post(
        f"/api/work-items/{item_id}/updates",
        json={"event_type": "Pause", "summary": "Paused", "reason": reason},
    )
    assert response.status_code == 201, response.get_json()


def test_update_work_item_changes_editable_fields(client: FlaskClient) -> None:
    item = make_work_item(client)
    response = client.patch(
        f"/api/work-items/{item['work_item_id']}",
        json={"title": "New title", "requester": "New requester"},
    )
    body = response.get_json()
    assert response.status_code == 200
    assert body["title"] == "New title"
    assert body["requester"] == "New requester"


def test_update_work_item_updates_updated_at(client: FlaskClient) -> None:
    item = make_work_item(client)
    response = client.patch(f"/api/work-items/{item['work_item_id']}", json={"priority": 1})
    body = response.get_json()
    assert body["updated_at"] >= item["updated_at"]


def test_update_work_item_rejects_invalid_work_type(client: FlaskClient) -> None:
    item = make_work_item(client)
    response = client.patch(
        f"/api/work-items/{item['work_item_id']}", json={"work_type": "Consulting"}
    )
    assert response.status_code == 400


def test_update_work_item_rejects_status(client: FlaskClient) -> None:
    item = make_work_item(client)
    response = client.patch(f"/api/work-items/{item['work_item_id']}", json={"status": "Waiting"})
    assert response.status_code == 400
    error = response.get_json()["error"]
    assert "Update" in error and "Mark done" in error and "Cancel" in error and "Reopen" in error


def test_update_paused_item_allows_other_field_changes(client: FlaskClient) -> None:
    # v2 removed the old "Paused items can only be edited to Cancelled" rule —
    # status can't be touched by PATCH at all now, so a Paused item is editable
    # like any other open item.
    item = make_work_item(client)
    item_id = item["work_item_id"]
    _pause(client, item_id)

    response = client.patch(f"/api/work-items/{item_id}", json={"priority": 1})
    assert response.status_code == 200
    assert response.get_json()["priority"] == 1
    assert response.get_json()["status"] == "Paused"


def test_update_priority_with_change_reason_creates_update_event(client: FlaskClient) -> None:
    item = make_work_item(client, priority=2)
    item_id = item["work_item_id"]
    client.patch(
        f"/api/work-items/{item_id}",
        json={"priority": 1, "change_reason": "Director escalated"},
    )

    events = _events(client, item_id)
    assert len(events) == 1
    assert events[0]["event_type"] == "Update"
    assert events[0]["summary"] == "Priority 2 → 1"
    assert events[0]["reason"] == "Director escalated"


def test_update_due_date_with_change_reason_creates_update_event(client: FlaskClient) -> None:
    item = make_work_item(client, due_date="2026-10-03")
    item_id = item["work_item_id"]
    client.patch(
        f"/api/work-items/{item_id}",
        json={"due_date": "2026-10-10", "change_reason": "Vendor slipped"},
    )

    events = _events(client, item_id)
    assert events[0]["summary"] == "Due date 2026-10-03 → 2026-10-10"


def test_update_both_priority_and_due_date_creates_one_joined_event(client: FlaskClient) -> None:
    item = make_work_item(client, priority=2, due_date="2026-10-03")
    item_id = item["work_item_id"]
    client.patch(
        f"/api/work-items/{item_id}",
        json={"priority": 1, "due_date": "2026-10-10", "change_reason": "Escalated and slipped"},
    )

    events = _events(client, item_id)
    assert len(events) == 1
    assert events[0]["summary"] == "Priority 2 → 1; Due date 2026-10-03 → 2026-10-10"


def test_update_priority_without_change_reason_creates_no_event(client: FlaskClient) -> None:
    item = make_work_item(client, priority=2)
    item_id = item["work_item_id"]
    client.patch(f"/api/work-items/{item_id}", json={"priority": 1})

    assert _events(client, item_id) == []


def test_update_with_change_reason_but_no_actual_change_creates_no_event(
    client: FlaskClient,
) -> None:
    item = make_work_item(client, priority=2, due_date="2026-10-03")
    item_id = item["work_item_id"]
    client.patch(
        f"/api/work-items/{item_id}",
        json={"priority": 2, "due_date": "2026-10-03", "change_reason": "Nothing actually changed"},
    )

    assert _events(client, item_id) == []


def test_update_rejects_blanking_next_action_while_open(client: FlaskClient) -> None:
    item = make_work_item(client)
    response = client.patch(f"/api/work-items/{item['work_item_id']}", json={"next_action": ""})
    assert response.status_code == 400
    assert "next_action" in response.get_json()["error"]


def test_update_returns_404_for_missing_id(client: FlaskClient) -> None:
    response = client.patch("/api/work-items/does-not-exist", json={"priority": 1})
    assert response.status_code == 404


def test_update_closed_item_keeps_next_action_null(client: FlaskClient) -> None:
    item = make_work_item(client)
    item_id = item["work_item_id"]
    client.post(f"/api/work-items/{item_id}/done", json={})

    # Even though the request sends a next_action, a closed item's stays null —
    # only Reopen can set one again.
    response = client.patch(f"/api/work-items/{item_id}", json={"next_action": "Try to set this"})
    assert response.status_code == 200
    assert response.get_json()["next_action"] is None
    assert response.get_json()["status"] == "Done"


def test_update_closed_item_still_allows_other_field_changes(client: FlaskClient) -> None:
    item = make_work_item(client)
    item_id = item["work_item_id"]
    client.post(f"/api/work-items/{item_id}/done", json={})

    response = client.patch(f"/api/work-items/{item_id}", json={"title": "Renamed after done"})
    assert response.status_code == 200
    assert response.get_json()["title"] == "Renamed after done"
