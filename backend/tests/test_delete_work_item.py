"""DELETE /api/work-items/<id> — D15 (exact-title confirmation, cascade delete)."""

from __future__ import annotations

from flask.testing import FlaskClient

from tests.conftest import make_work_item


def test_delete_rejects_missing_confirm_title(client: FlaskClient) -> None:
    item = make_work_item(client)
    response = client.delete(f"/api/work-items/{item['work_item_id']}", json={})
    assert response.status_code == 400


def test_delete_rejects_wrong_title(client: FlaskClient) -> None:
    item = make_work_item(client, title="Exact title")
    response = client.delete(
        f"/api/work-items/{item['work_item_id']}", json={"confirm_title": "Wrong title"}
    )
    assert response.status_code == 400
    assert "confirm_title" in response.get_json()["error"]

    # item must still exist
    assert client.get(f"/api/work-items/{item['work_item_id']}").status_code == 200


def test_delete_succeeds_with_exact_title_match(client: FlaskClient) -> None:
    item = make_work_item(client, title="Exact title")
    response = client.delete(
        f"/api/work-items/{item['work_item_id']}", json={"confirm_title": "Exact title"}
    )
    assert response.status_code == 204
    assert client.get(f"/api/work-items/{item['work_item_id']}").status_code == 404


def test_delete_cascades_events_and_artifacts(client: FlaskClient) -> None:
    item = make_work_item(client, title="Cascade me")
    item_id = item["work_item_id"]
    update_response = client.post(
        f"/api/work-items/{item_id}/updates",
        json={"event_type": "Discovery", "summary": "Found something"},
    )
    event_id = update_response.get_json()["events"][0]["event_id"]
    artifact_response = client.post(
        f"/api/work-items/{item_id}/artifacts",
        json={"file_name": "Doc", "link": "https://example.com"},
    )
    artifact_id = artifact_response.get_json()["artifact_id"]

    response = client.delete(f"/api/work-items/{item_id}", json={"confirm_title": "Cascade me"})
    assert response.status_code == 204

    # The events/artifacts routes 404 on the parent item first, so check indirectly
    # via a fresh item PATCH-ing the now-orphaned event/artifact ids is not possible
    # (no route takes just an id without a parent lookup for events); instead PATCH
    # them directly to prove the rows are gone.
    assert client.patch(f"/api/events/{event_id}", json={"summary": "x"}).status_code == 404
    assert client.patch(f"/api/artifacts/{artifact_id}", json={"file_name": "x"}).status_code == 404


def test_delete_returns_404_for_missing_id(client: FlaskClient) -> None:
    response = client.delete("/api/work-items/does-not-exist", json={"confirm_title": "x"})
    assert response.status_code == 404
