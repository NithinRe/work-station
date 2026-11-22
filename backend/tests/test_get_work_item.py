"""GET /api/work-items/<id> — item detail with its events and artifacts
(events ordered event_at DESC, then insert order DESC — D51)."""

from __future__ import annotations

from flask.testing import FlaskClient

from tests.conftest import make_work_item


def test_get_work_item_returns_item_with_events_and_artifacts(client: FlaskClient) -> None:
    item = make_work_item(client)
    item_id = item["work_item_id"]
    client.post(
        f"/api/work-items/{item_id}/updates",
        json={"event_type": "Discovery", "summary": "Found in kickoff call"},
    )
    client.post(
        f"/api/work-items/{item_id}/artifacts",
        json={"file_name": "Vendor SOW", "link": "https://example.com/sow"},
    )

    response = client.get(f"/api/work-items/{item_id}")
    body = response.get_json()
    assert response.status_code == 200
    assert body["work_item_id"] == item_id
    assert len(body["events"]) == 1
    assert body["events"][0]["summary"] == "Found in kickoff call"
    assert len(body["artifacts"]) == 1
    assert body["artifacts"][0]["file_name"] == "Vendor SOW"


def test_get_work_item_events_are_newest_first(client: FlaskClient) -> None:
    item_id = make_work_item(client)["work_item_id"]
    client.post(
        f"/api/work-items/{item_id}/updates",
        json={"event_type": "Discovery", "summary": "First", "event_at": "2026-09-01T00:00:00Z"},
    )
    client.post(
        f"/api/work-items/{item_id}/updates",
        json={"event_type": "Update", "summary": "Second", "event_at": "2026-09-15T00:00:00Z"},
    )

    body = client.get(f"/api/work-items/{item_id}").get_json()
    summaries = [event["summary"] for event in body["events"]]
    assert summaries == ["Second", "First"]


def test_get_work_item_events_with_same_event_at_break_ties_by_insert_order(
    client: FlaskClient,
) -> None:
    item_id = make_work_item(client)["work_item_id"]
    same_time = "2026-09-01T00:00:00Z"
    client.post(
        f"/api/work-items/{item_id}/updates",
        json={"event_type": "Discovery", "summary": "Written first", "event_at": same_time},
    )
    client.post(
        f"/api/work-items/{item_id}/updates",
        json={"event_type": "Discovery", "summary": "Written second", "event_at": same_time},
    )

    body = client.get(f"/api/work-items/{item_id}").get_json()
    summaries = [event["summary"] for event in body["events"]]
    # Same event_at -> most recently inserted comes first.
    assert summaries == ["Written second", "Written first"]


def test_get_work_item_returns_404_for_missing_id(client: FlaskClient) -> None:
    response = client.get("/api/work-items/does-not-exist")
    assert response.status_code == 404
    assert "does-not-exist" in response.get_json()["error"]
