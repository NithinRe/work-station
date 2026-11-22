"""POST /api/work-items/<id>/done, /cancel, /reopen — D16, D31, D41, D42. Edit
(PATCH) no longer touches status at all; these three endpoints are now the
only way to close, cancel or reopen a work item."""

from __future__ import annotations

from flask.testing import FlaskClient

from tests.conftest import make_work_item

# --- done ---------------------------------------------------------------


def test_done_from_active_succeeds(client: FlaskClient) -> None:
    item = make_work_item(client, status="Active")
    response = client.post(f"/api/work-items/{item['work_item_id']}/done", json={})
    body = response.get_json()
    assert response.status_code == 200
    assert body["status"] == "Done"
    assert body["next_action"] is None


def test_done_from_waiting_succeeds(client: FlaskClient) -> None:
    item = make_work_item(client, status="Waiting")
    response = client.post(f"/api/work-items/{item['work_item_id']}/done", json={})
    assert response.status_code == 200
    assert response.get_json()["status"] == "Done"


def test_done_records_marked_done_event(client: FlaskClient) -> None:
    item = make_work_item(client)
    response = client.post(f"/api/work-items/{item['work_item_id']}/done", json={})
    events = response.get_json()["events"]
    assert len(events) == 1
    assert events[0]["event_type"] == "Update"
    assert events[0]["summary"] == "Marked done"
    assert events[0]["reason"] is None


def test_done_with_completion_note_stores_it_as_the_event_reason(client: FlaskClient) -> None:
    item = make_work_item(client)
    response = client.post(
        f"/api/work-items/{item['work_item_id']}/done",
        json={"completion_note": "Delivered the final report"},
    )
    events = response.get_json()["events"]
    assert events[0]["reason"] == "Delivered the final report"


def test_done_from_paused_is_rejected(client: FlaskClient) -> None:
    item = make_work_item(client)
    item_id = item["work_item_id"]
    client.post(
        f"/api/work-items/{item_id}/updates",
        json={"event_type": "Pause", "summary": "Pausing", "reason": "waiting"},
    )
    response = client.post(f"/api/work-items/{item_id}/done", json={})
    assert response.status_code == 409
    assert "Resume" in response.get_json()["error"]


def test_done_from_done_is_rejected(client: FlaskClient) -> None:
    item = make_work_item(client)
    item_id = item["work_item_id"]
    client.post(f"/api/work-items/{item_id}/done", json={})
    response = client.post(f"/api/work-items/{item_id}/done", json={})
    assert response.status_code == 409


def test_done_from_cancelled_is_rejected(client: FlaskClient) -> None:
    item = make_work_item(client)
    item_id = item["work_item_id"]
    client.post(f"/api/work-items/{item_id}/cancel", json={"reason": "not needed"})
    response = client.post(f"/api/work-items/{item_id}/done", json={})
    assert response.status_code == 409
    assert "Reopen" in response.get_json()["error"]


def test_done_returns_404_for_missing_id(client: FlaskClient) -> None:
    response = client.post("/api/work-items/does-not-exist/done", json={})
    assert response.status_code == 404


# --- cancel ---------------------------------------------------------------


def test_cancel_requires_reason(client: FlaskClient) -> None:
    item = make_work_item(client)
    response = client.post(f"/api/work-items/{item['work_item_id']}/cancel", json={})
    assert response.status_code == 400
    assert "reason" in response.get_json()["error"]


def test_cancel_rejects_blank_reason(client: FlaskClient) -> None:
    item = make_work_item(client)
    response = client.post(f"/api/work-items/{item['work_item_id']}/cancel", json={"reason": "   "})
    assert response.status_code == 400


def test_cancel_from_active_succeeds(client: FlaskClient) -> None:
    item = make_work_item(client, status="Active")
    response = client.post(
        f"/api/work-items/{item['work_item_id']}/cancel", json={"reason": "no longer needed"}
    )
    body = response.get_json()
    assert response.status_code == 200
    assert body["status"] == "Cancelled"
    assert body["next_action"] is None


def test_cancel_from_paused_succeeds(client: FlaskClient) -> None:
    item = make_work_item(client)
    item_id = item["work_item_id"]
    client.post(
        f"/api/work-items/{item_id}/updates",
        json={"event_type": "Pause", "summary": "Pausing", "reason": "waiting"},
    )
    response = client.post(f"/api/work-items/{item_id}/cancel", json={"reason": "scrapped"})
    assert response.status_code == 200
    assert response.get_json()["status"] == "Cancelled"


def test_cancel_records_decision_event(client: FlaskClient) -> None:
    item = make_work_item(client)
    response = client.post(
        f"/api/work-items/{item['work_item_id']}/cancel", json={"reason": "no longer needed"}
    )
    events = response.get_json()["events"]
    assert len(events) == 1
    assert events[0]["event_type"] == "Decision"
    assert events[0]["summary"] == "Cancelled"
    assert events[0]["reason"] == "no longer needed"


def test_cancel_from_done_is_rejected(client: FlaskClient) -> None:
    item = make_work_item(client)
    item_id = item["work_item_id"]
    client.post(f"/api/work-items/{item_id}/done", json={})
    response = client.post(f"/api/work-items/{item_id}/cancel", json={"reason": "too late"})
    assert response.status_code == 409


def test_cancel_from_cancelled_is_rejected(client: FlaskClient) -> None:
    item = make_work_item(client)
    item_id = item["work_item_id"]
    client.post(f"/api/work-items/{item_id}/cancel", json={"reason": "first"})
    response = client.post(f"/api/work-items/{item_id}/cancel", json={"reason": "second"})
    assert response.status_code == 409


def test_cancel_returns_404_for_missing_id(client: FlaskClient) -> None:
    response = client.post("/api/work-items/does-not-exist/cancel", json={"reason": "x"})
    assert response.status_code == 404


# --- reopen -----------------------------------------------------------------


def test_reopen_requires_next_action(client: FlaskClient) -> None:
    item = make_work_item(client)
    item_id = item["work_item_id"]
    client.post(f"/api/work-items/{item_id}/done", json={})
    response = client.post(f"/api/work-items/{item_id}/reopen", json={})
    assert response.status_code == 400
    assert "next_action" in response.get_json()["error"]


def test_reopen_from_done_sets_active(client: FlaskClient) -> None:
    item = make_work_item(client)
    item_id = item["work_item_id"]
    client.post(f"/api/work-items/{item_id}/done", json={})

    response = client.post(
        f"/api/work-items/{item_id}/reopen", json={"next_action": "Pick it back up"}
    )
    body = response.get_json()
    assert response.status_code == 200
    assert body["status"] == "Active"
    assert body["next_action"] == "Pick it back up"


def test_reopen_from_cancelled_sets_active(client: FlaskClient) -> None:
    item = make_work_item(client)
    item_id = item["work_item_id"]
    client.post(f"/api/work-items/{item_id}/cancel", json={"reason": "paused indefinitely"})

    response = client.post(
        f"/api/work-items/{item_id}/reopen", json={"next_action": "Restart the work"}
    )
    assert response.status_code == 200
    assert response.get_json()["status"] == "Active"


def test_reopen_records_reopened_event_with_optional_reason(client: FlaskClient) -> None:
    item = make_work_item(client)
    item_id = item["work_item_id"]
    client.post(f"/api/work-items/{item_id}/done", json={})

    response = client.post(
        f"/api/work-items/{item_id}/reopen",
        json={"next_action": "Pick it back up", "reason": "Client asked again"},
    )
    events = response.get_json()["events"]
    assert events[0]["event_type"] == "Update"
    assert events[0]["summary"] == "Reopened"
    assert events[0]["reason"] == "Client asked again"


def test_reopen_from_an_open_item_is_rejected(client: FlaskClient) -> None:
    item = make_work_item(client, status="Active")
    response = client.post(
        f"/api/work-items/{item['work_item_id']}/reopen", json={"next_action": "x"}
    )
    assert response.status_code == 409


def test_reopen_returns_404_for_missing_id(client: FlaskClient) -> None:
    response = client.post("/api/work-items/does-not-exist/reopen", json={"next_action": "x"})
    assert response.status_code == 404
