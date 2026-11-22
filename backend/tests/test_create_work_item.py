"""POST /api/work-items — D9, D11, D18, D23, D24 (migration 001 CHECK constraints)."""

from __future__ import annotations

from flask.testing import FlaskClient

from tests.conftest import make_work_item

VALID_PAYLOAD = {
    "title": "Vendor go-live coordination",
    "work_type": "Program management",
    "requester": "Ops director",
    "current_understanding": "Vendor needs test data before go-live",
    "due_date": "2027-04-01",
    "next_action": "Chase vendor for revised test plan",
}


def test_create_work_item_succeeds_with_all_required_fields(client: FlaskClient) -> None:
    response = client.post("/api/work-items", json=VALID_PAYLOAD)
    body = response.get_json()
    assert response.status_code == 201
    assert body["title"] == "Vendor go-live coordination"
    assert body["work_item_id"]
    assert body["created_at"] == body["updated_at"]


def test_create_work_item_defaults_status_to_active(client: FlaskClient) -> None:
    body = make_work_item(client)
    assert body["status"] == "Active"


def test_create_work_item_allows_explicit_status_waiting(client: FlaskClient) -> None:
    body = make_work_item(client, status="Waiting")
    assert body["status"] == "Waiting"


def test_create_work_item_defaults_priority_to_medium(client: FlaskClient) -> None:
    body = make_work_item(client)
    assert body["priority"] == 2


def test_create_work_item_accepts_explicit_priority(client: FlaskClient) -> None:
    body = make_work_item(client, priority=1)
    assert body["priority"] == 1


def test_create_work_item_rejects_missing_title(client: FlaskClient) -> None:
    payload = {k: v for k, v in VALID_PAYLOAD.items() if k != "title"}
    response = client.post("/api/work-items", json=payload)
    assert response.status_code == 400
    assert "title" in response.get_json()["error"]


def test_create_work_item_rejects_blank_title(client: FlaskClient) -> None:
    response = client.post("/api/work-items", json={**VALID_PAYLOAD, "title": "   "})
    assert response.status_code == 400
    assert "title" in response.get_json()["error"]


def test_create_work_item_rejects_missing_work_type(client: FlaskClient) -> None:
    payload = {k: v for k, v in VALID_PAYLOAD.items() if k != "work_type"}
    response = client.post("/api/work-items", json=payload)
    assert response.status_code == 400


def test_create_work_item_rejects_invalid_work_type(client: FlaskClient) -> None:
    response = client.post("/api/work-items", json={**VALID_PAYLOAD, "work_type": "Consulting"})
    assert response.status_code == 400
    assert "work_type" in response.get_json()["error"]


def test_create_work_item_rejects_missing_requester(client: FlaskClient) -> None:
    payload = {k: v for k, v in VALID_PAYLOAD.items() if k != "requester"}
    response = client.post("/api/work-items", json=payload)
    assert response.status_code == 400


def test_create_work_item_rejects_missing_current_understanding(client: FlaskClient) -> None:
    payload = {k: v for k, v in VALID_PAYLOAD.items() if k != "current_understanding"}
    response = client.post("/api/work-items", json=payload)
    assert response.status_code == 400


def test_create_work_item_rejects_missing_next_action(client: FlaskClient) -> None:
    payload = {k: v for k, v in VALID_PAYLOAD.items() if k != "next_action"}
    response = client.post("/api/work-items", json=payload)
    assert response.status_code == 400


def test_create_work_item_rejects_missing_due_date(client: FlaskClient) -> None:
    payload = {k: v for k, v in VALID_PAYLOAD.items() if k != "due_date"}
    response = client.post("/api/work-items", json=payload)
    assert response.status_code == 400


def test_create_work_item_rejects_badly_formatted_due_date(client: FlaskClient) -> None:
    response = client.post("/api/work-items", json={**VALID_PAYLOAD, "due_date": "04/01/2027"})
    assert response.status_code == 400
    assert "due_date" in response.get_json()["error"]


def test_create_work_item_rejects_impossible_calendar_date(client: FlaskClient) -> None:
    response = client.post("/api/work-items", json={**VALID_PAYLOAD, "due_date": "2026-02-30"})
    assert response.status_code == 400
    assert "due_date" in response.get_json()["error"]


def test_create_work_item_rejects_status_paused(client: FlaskClient) -> None:
    response = client.post("/api/work-items", json={**VALID_PAYLOAD, "status": "Paused"})
    assert response.status_code == 400
    assert "status" in response.get_json()["error"]


def test_create_work_item_rejects_status_done(client: FlaskClient) -> None:
    response = client.post("/api/work-items", json={**VALID_PAYLOAD, "status": "Done"})
    assert response.status_code == 400


def test_create_work_item_rejects_status_cancelled(client: FlaskClient) -> None:
    response = client.post("/api/work-items", json={**VALID_PAYLOAD, "status": "Cancelled"})
    assert response.status_code == 400


def test_create_work_item_rejects_out_of_range_priority(client: FlaskClient) -> None:
    response = client.post("/api/work-items", json={**VALID_PAYLOAD, "priority": 7})
    assert response.status_code == 400
    assert "priority" in response.get_json()["error"]


def test_create_work_item_rejects_text_priority(client: FlaskClient) -> None:
    response = client.post("/api/work-items", json={**VALID_PAYLOAD, "priority": "High"})
    assert response.status_code == 400


def test_create_work_item_rejects_non_json_body(client: FlaskClient) -> None:
    response = client.post("/api/work-items", data="not json", content_type="text/plain")
    assert response.status_code == 400
