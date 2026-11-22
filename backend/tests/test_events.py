"""PATCH /api/events/<id> — D17, D30, D51. Event creation moved to
POST /api/work-items/<id>/updates in v2 (see test_updates.py); this file only
covers editing an existing event."""

from __future__ import annotations

from flask.testing import FlaskClient

from tests.conftest import make_work_item


def _create_event(
    client: FlaskClient, item_id: str, event_type: str, summary: str, reason: str | None = None
) -> str:
    payload: dict[str, str] = {"event_type": event_type, "summary": summary}
    if reason is not None:
        payload["reason"] = reason
    response = client.post(f"/api/work-items/{item_id}/updates", json=payload)
    assert response.status_code == 201, response.get_json()
    event_id = str(response.get_json()["events"][0]["event_id"])
    return event_id


def test_update_event_can_change_summary_reason_git_commit_event_at(client: FlaskClient) -> None:
    item_id = make_work_item(client)["work_item_id"]
    event_id = _create_event(client, item_id, "Discovery", "Original")

    response = client.patch(
        f"/api/events/{event_id}",
        json={
            "summary": "Corrected summary",
            "reason": "Found more context",
            "git_commit": "abc1234",
            "event_at": "2026-09-01T12:00:00Z",
        },
    )
    body = response.get_json()
    assert response.status_code == 200
    assert body["summary"] == "Corrected summary"
    assert body["reason"] == "Found more context"
    assert body["git_commit"] == "abc1234"
    assert body["event_at"] == "2026-09-01T12:00:00Z"


def test_update_event_accepts_offset_event_at_normalized_to_utc(client: FlaskClient) -> None:
    item_id = make_work_item(client)["work_item_id"]
    event_id = _create_event(client, item_id, "Discovery", "Original")

    response = client.patch(
        f"/api/events/{event_id}", json={"event_at": "2026-09-01T20:00:00+05:30"}
    )
    assert response.status_code == 200
    assert response.get_json()["event_at"] == "2026-09-01T14:30:00Z"


def test_update_event_rejects_naive_event_at(client: FlaskClient) -> None:
    item_id = make_work_item(client)["work_item_id"]
    event_id = _create_event(client, item_id, "Discovery", "Original")

    response = client.patch(f"/api/events/{event_id}", json={"event_at": "2026-09-01T12:00:00"})
    assert response.status_code == 400
    assert "event_at" in response.get_json()["error"]


def test_update_event_rejects_garbage_event_at(client: FlaskClient) -> None:
    item_id = make_work_item(client)["work_item_id"]
    event_id = _create_event(client, item_id, "Discovery", "Original")

    response = client.patch(f"/api/events/{event_id}", json={"event_at": "not a date"})
    assert response.status_code == 400


def test_update_event_bumps_parent_work_item_updated_at(client: FlaskClient) -> None:
    item = make_work_item(client)
    item_id = item["work_item_id"]
    event_id = _create_event(client, item_id, "Discovery", "Original")

    response = client.patch(f"/api/events/{event_id}", json={"summary": "Edited"})
    assert response.status_code == 200

    refreshed = client.get(f"/api/work-items/{item_id}").get_json()
    assert refreshed["updated_at"] >= item["updated_at"]


def test_update_event_rejects_changing_event_type(client: FlaskClient) -> None:
    item_id = make_work_item(client)["work_item_id"]
    event_id = _create_event(client, item_id, "Discovery", "Original")

    response = client.patch(f"/api/events/{event_id}", json={"event_type": "Decision"})
    assert response.status_code == 400
    assert "event_type" in response.get_json()["error"]


def test_update_event_rejects_changing_work_item_id(client: FlaskClient) -> None:
    item_id = make_work_item(client)["work_item_id"]
    other_item_id = make_work_item(client, title="Other item")["work_item_id"]
    event_id = _create_event(client, item_id, "Discovery", "Original")

    response = client.patch(f"/api/events/{event_id}", json={"work_item_id": other_item_id})
    assert response.status_code == 400


def test_update_event_rejects_clearing_reason_on_pause_event(client: FlaskClient) -> None:
    item_id = make_work_item(client)["work_item_id"]
    event_id = _create_event(client, item_id, "Pause", "Pausing", reason="waiting on vendor")

    response = client.patch(f"/api/events/{event_id}", json={"reason": None})
    assert response.status_code == 400
    assert "reason" in response.get_json()["error"]


def test_update_event_rejects_clearing_reason_on_resume_event(client: FlaskClient) -> None:
    item_id = make_work_item(client)["work_item_id"]
    _create_event(client, item_id, "Pause", "Pausing", reason="waiting")
    resume_id = _create_event(client, item_id, "Resume", "Resuming", reason="vendor responded")

    response = client.patch(f"/api/events/{resume_id}", json={"reason": "   "})
    assert response.status_code == 400


def test_update_event_allows_clearing_reason_on_discovery_event(client: FlaskClient) -> None:
    item_id = make_work_item(client)["work_item_id"]
    event_id = _create_event(client, item_id, "Discovery", "Found something", reason="context")

    response = client.patch(f"/api/events/{event_id}", json={"reason": None})
    assert response.status_code == 200
    assert response.get_json()["reason"] is None


def test_update_event_returns_404_for_missing_id(client: FlaskClient) -> None:
    response = client.patch("/api/events/does-not-exist", json={"summary": "x"})
    assert response.status_code == 404


def test_update_event_rejects_empty_body(client: FlaskClient) -> None:
    item_id = make_work_item(client)["work_item_id"]
    event_id = _create_event(client, item_id, "Discovery", "Found something")

    response = client.patch(f"/api/events/{event_id}", json={})
    assert response.status_code == 400


def test_no_delete_route_exists_for_events(client: FlaskClient) -> None:
    item_id = make_work_item(client)["work_item_id"]
    event_id = _create_event(client, item_id, "Discovery", "Found something")

    response = client.delete(f"/api/events/{event_id}")
    assert response.status_code == 405
