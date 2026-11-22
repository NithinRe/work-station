"""POST /api/work-items/<id>/updates — the Update dialog (D37, D45). One event
plus optional item-field changes (current_understanding, next_action,
Active/Waiting status, due_date), saved together in one transaction (D10)."""

from __future__ import annotations

from typing import Any, cast

from flask.testing import FlaskClient

from tests.conftest import make_work_item


def _events(client: FlaskClient, item_id: str) -> list[dict[str, Any]]:
    body = client.get(f"/api/work-items/{item_id}").get_json()
    return cast(list[dict[str, Any]], body["events"])


def test_create_update_records_a_discovery_event(client: FlaskClient) -> None:
    item_id = make_work_item(client)["work_item_id"]
    response = client.post(
        f"/api/work-items/{item_id}/updates",
        json={"event_type": "Discovery", "summary": "Found in kickoff call"},
    )
    body = response.get_json()
    assert response.status_code == 201
    assert body["events"][0]["event_type"] == "Discovery"
    assert body["events"][0]["summary"] == "Found in kickoff call"
    assert body["artifacts"] == []


def test_create_update_rejects_invalid_event_type(client: FlaskClient) -> None:
    item_id = make_work_item(client)["work_item_id"]
    response = client.post(
        f"/api/work-items/{item_id}/updates",
        json={"event_type": "Gossip", "summary": "whatever"},
    )
    assert response.status_code == 400


def test_create_update_rejects_missing_summary(client: FlaskClient) -> None:
    item_id = make_work_item(client)["work_item_id"]
    response = client.post(f"/api/work-items/{item_id}/updates", json={"event_type": "Discovery"})
    assert response.status_code == 400


def test_create_update_returns_404_for_missing_work_item(client: FlaskClient) -> None:
    response = client.post(
        "/api/work-items/does-not-exist/updates",
        json={"event_type": "Discovery", "summary": "x"},
    )
    assert response.status_code == 404


def test_create_update_rejects_on_a_done_item(client: FlaskClient) -> None:
    item_id = make_work_item(client)["work_item_id"]
    client.post(f"/api/work-items/{item_id}/done", json={})

    response = client.post(
        f"/api/work-items/{item_id}/updates",
        json={"event_type": "Discovery", "summary": "too late"},
    )
    assert response.status_code == 409
    assert "Reopen" in response.get_json()["error"]


def test_create_update_rejects_on_a_cancelled_item(client: FlaskClient) -> None:
    item_id = make_work_item(client)["work_item_id"]
    client.post(f"/api/work-items/{item_id}/cancel", json={"reason": "not needed"})

    response = client.post(
        f"/api/work-items/{item_id}/updates",
        json={"event_type": "Discovery", "summary": "too late"},
    )
    assert response.status_code == 409


def test_pause_from_active_sets_status_paused(client: FlaskClient) -> None:
    item_id = make_work_item(client, status="Active")["work_item_id"]
    response = client.post(
        f"/api/work-items/{item_id}/updates",
        json={"event_type": "Pause", "summary": "Pausing", "reason": "waiting on vendor"},
    )
    assert response.status_code == 201
    assert response.get_json()["status"] == "Paused"


def test_pause_from_waiting_sets_status_paused(client: FlaskClient) -> None:
    item_id = make_work_item(client, status="Waiting")["work_item_id"]
    response = client.post(
        f"/api/work-items/{item_id}/updates",
        json={"event_type": "Pause", "summary": "Pausing", "reason": "on hold"},
    )
    assert response.status_code == 201
    assert response.get_json()["status"] == "Paused"


def test_pause_rejects_missing_reason(client: FlaskClient) -> None:
    item_id = make_work_item(client)["work_item_id"]
    response = client.post(
        f"/api/work-items/{item_id}/updates",
        json={"event_type": "Pause", "summary": "Pausing"},
    )
    assert response.status_code == 400
    assert "reason" in response.get_json()["error"]
    assert client.get(f"/api/work-items/{item_id}").get_json()["status"] == "Active"


def test_pause_rejects_blank_reason(client: FlaskClient) -> None:
    item_id = make_work_item(client)["work_item_id"]
    response = client.post(
        f"/api/work-items/{item_id}/updates",
        json={"event_type": "Pause", "summary": "Pausing", "reason": "   "},
    )
    assert response.status_code == 400


def test_pause_from_paused_is_rejected(client: FlaskClient) -> None:
    item_id = make_work_item(client)["work_item_id"]
    client.post(
        f"/api/work-items/{item_id}/updates",
        json={"event_type": "Pause", "summary": "Pausing", "reason": "first pause"},
    )
    response = client.post(
        f"/api/work-items/{item_id}/updates",
        json={"event_type": "Pause", "summary": "Pausing again", "reason": "second pause"},
    )
    assert response.status_code == 409


def test_pause_from_done_is_rejected_because_the_item_is_closed(client: FlaskClient) -> None:
    item_id = make_work_item(client)["work_item_id"]
    client.post(f"/api/work-items/{item_id}/done", json={})
    response = client.post(
        f"/api/work-items/{item_id}/updates",
        json={"event_type": "Pause", "summary": "Pausing", "reason": "why not"},
    )
    # Closed items are rejected before the Pause/Resume rule is even checked.
    assert response.status_code == 409
    assert "Reopen" in response.get_json()["error"]


def test_resume_from_paused_sets_status_active(client: FlaskClient) -> None:
    item_id = make_work_item(client)["work_item_id"]
    client.post(
        f"/api/work-items/{item_id}/updates",
        json={"event_type": "Pause", "summary": "Pausing", "reason": "waiting on vendor"},
    )
    response = client.post(
        f"/api/work-items/{item_id}/updates",
        json={"event_type": "Resume", "summary": "Resuming", "reason": "vendor responded"},
    )
    assert response.status_code == 201
    assert response.get_json()["status"] == "Active"


def test_resume_rejects_missing_reason(client: FlaskClient) -> None:
    item_id = make_work_item(client)["work_item_id"]
    client.post(
        f"/api/work-items/{item_id}/updates",
        json={"event_type": "Pause", "summary": "Pausing", "reason": "waiting"},
    )
    response = client.post(
        f"/api/work-items/{item_id}/updates",
        json={"event_type": "Resume", "summary": "Resuming"},
    )
    assert response.status_code == 400
    assert "reason" in response.get_json()["error"]


def test_resume_from_active_is_rejected(client: FlaskClient) -> None:
    item_id = make_work_item(client, status="Active")["work_item_id"]
    response = client.post(
        f"/api/work-items/{item_id}/updates",
        json={"event_type": "Resume", "summary": "Resuming", "reason": "why not"},
    )
    assert response.status_code == 409


def test_status_switch_to_waiting_creates_status_change_event(client: FlaskClient) -> None:
    item_id = make_work_item(client, status="Active")["work_item_id"]
    response = client.post(
        f"/api/work-items/{item_id}/updates",
        json={
            "event_type": "Update",
            "summary": "Sent the ask to the vendor",
            "status": "Waiting",
            "reason": "Blocked on their reply",
        },
    )
    body = response.get_json()
    assert response.status_code == 201
    assert body["status"] == "Waiting"
    events = body["events"]
    assert len(events) == 2
    summaries = {event["summary"] for event in events}
    assert "Sent the ask to the vendor" in summaries
    assert "Status Active → Waiting" in summaries
    status_event = next(e for e in events if e["summary"] == "Status Active → Waiting")
    assert status_event["reason"] == "Blocked on their reply"


def test_status_unchanged_creates_no_extra_event(client: FlaskClient) -> None:
    item_id = make_work_item(client, status="Active")["work_item_id"]
    response = client.post(
        f"/api/work-items/{item_id}/updates",
        json={"event_type": "Discovery", "summary": "Just a note", "status": "Active"},
    )
    assert response.status_code == 201
    assert len(response.get_json()["events"]) == 1


def test_due_date_change_creates_due_date_event(client: FlaskClient) -> None:
    item_id = make_work_item(client, due_date="2026-10-03")["work_item_id"]
    response = client.post(
        f"/api/work-items/{item_id}/updates",
        json={
            "event_type": "Update",
            "summary": "Vendor slipped the date",
            "due_date": "2026-10-10",
            "reason": "Vendor slipped",
        },
    )
    body = response.get_json()
    assert response.status_code == 201
    assert body["due_date"] == "2026-10-10"
    events = body["events"]
    assert len(events) == 2
    summaries = {event["summary"] for event in events}
    assert "Due date 2026-10-03 → 2026-10-10" in summaries


def test_status_and_due_date_change_together_create_one_joined_bookkeeping_event(
    client: FlaskClient,
) -> None:
    # Coordinator decision: status and due_date changing together write ONE
    # joined Update event (matching PATCH's D14 join style), not one per
    # field — history must not become an activity log.
    item_id = make_work_item(client, status="Active", due_date="2026-10-03")["work_item_id"]
    response = client.post(
        f"/api/work-items/{item_id}/updates",
        json={
            "event_type": "Update",
            "summary": "Vendor replied with a new plan",
            "status": "Waiting",
            "due_date": "2026-10-10",
            "reason": "New plan from vendor",
        },
    )
    body = response.get_json()
    assert response.status_code == 201
    events = body["events"]
    assert len(events) == 2
    summaries = {event["summary"] for event in events}
    assert summaries == {
        "Vendor replied with a new plan",
        "Status Active → Waiting; Due date 2026-10-03 → 2026-10-10",
    }
    joined_event = next(e for e in events if e["summary"] != "Vendor replied with a new plan")
    assert joined_event["reason"] == "New plan from vendor"


def test_status_cannot_combine_with_pause(client: FlaskClient) -> None:
    item_id = make_work_item(client, status="Active")["work_item_id"]
    response = client.post(
        f"/api/work-items/{item_id}/updates",
        json={
            "event_type": "Pause",
            "summary": "Pausing",
            "reason": "waiting",
            "status": "Waiting",
        },
    )
    assert response.status_code == 400


def test_status_cannot_be_sent_for_a_paused_item(client: FlaskClient) -> None:
    item_id = make_work_item(client)["work_item_id"]
    client.post(
        f"/api/work-items/{item_id}/updates",
        json={"event_type": "Pause", "summary": "Pausing", "reason": "waiting"},
    )
    response = client.post(
        f"/api/work-items/{item_id}/updates",
        json={"event_type": "Discovery", "summary": "note", "status": "Active"},
    )
    assert response.status_code == 409
    assert "Resume" in response.get_json()["error"]


def test_status_must_be_active_or_waiting(client: FlaskClient) -> None:
    item_id = make_work_item(client, status="Active")["work_item_id"]
    response = client.post(
        f"/api/work-items/{item_id}/updates",
        json={"event_type": "Discovery", "summary": "note", "status": "Done"},
    )
    assert response.status_code == 400


def test_current_understanding_and_next_action_can_be_updated(client: FlaskClient) -> None:
    item_id = make_work_item(client)["work_item_id"]
    response = client.post(
        f"/api/work-items/{item_id}/updates",
        json={
            "event_type": "Update",
            "summary": "Reframed the ask",
            "current_understanding": "New understanding of the request",
            "next_action": "New next step",
        },
    )
    body = response.get_json()
    assert response.status_code == 201
    assert body["current_understanding"] == "New understanding of the request"
    assert body["next_action"] == "New next step"


def test_next_action_rejects_blank_if_sent(client: FlaskClient) -> None:
    item_id = make_work_item(client)["work_item_id"]
    response = client.post(
        f"/api/work-items/{item_id}/updates",
        json={"event_type": "Discovery", "summary": "note", "next_action": "   "},
    )
    assert response.status_code == 400


def test_event_at_accepts_z_and_stores_as_is(client: FlaskClient) -> None:
    item_id = make_work_item(client)["work_item_id"]
    response = client.post(
        f"/api/work-items/{item_id}/updates",
        json={
            "event_type": "Discovery",
            "summary": "note",
            "event_at": "2026-09-01T12:00:00Z",
        },
    )
    assert response.get_json()["events"][0]["event_at"] == "2026-09-01T12:00:00Z"


def test_event_at_accepts_offset_and_normalizes_to_utc(client: FlaskClient) -> None:
    item_id = make_work_item(client)["work_item_id"]
    response = client.post(
        f"/api/work-items/{item_id}/updates",
        json={
            "event_type": "Discovery",
            "summary": "note",
            "event_at": "2026-09-01T17:30:00+05:30",
        },
    )
    assert response.get_json()["events"][0]["event_at"] == "2026-09-01T12:00:00Z"


def test_event_at_rejects_naive_timestamp(client: FlaskClient) -> None:
    item_id = make_work_item(client)["work_item_id"]
    response = client.post(
        f"/api/work-items/{item_id}/updates",
        json={"event_type": "Discovery", "summary": "note", "event_at": "2026-09-01T12:00:00"},
    )
    assert response.status_code == 400
    assert "event_at" in response.get_json()["error"]


def test_event_at_rejects_garbage(client: FlaskClient) -> None:
    item_id = make_work_item(client)["work_item_id"]
    response = client.post(
        f"/api/work-items/{item_id}/updates",
        json={"event_type": "Discovery", "summary": "note", "event_at": "banana"},
    )
    assert response.status_code == 400


def test_git_commit_is_stored_on_the_event(client: FlaskClient) -> None:
    item_id = make_work_item(client)["work_item_id"]
    response = client.post(
        f"/api/work-items/{item_id}/updates",
        json={"event_type": "Update", "summary": "Shipped the fix", "git_commit": "abc1234"},
    )
    assert response.get_json()["events"][0]["git_commit"] == "abc1234"
