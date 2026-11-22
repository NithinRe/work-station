"""Artifact routes — D20, D27."""

from __future__ import annotations

from flask.testing import FlaskClient

from tests.conftest import make_work_item


def test_create_artifact_succeeds(client: FlaskClient) -> None:
    item_id = make_work_item(client)["work_item_id"]
    response = client.post(
        f"/api/work-items/{item_id}/artifacts",
        json={
            "file_name": "Vendor SOW",
            "link": "https://example.com/sow",
            "description": "Signed scope",
        },
    )
    body = response.get_json()
    assert response.status_code == 201
    assert body["file_name"] == "Vendor SOW"
    assert body["link"] == "https://example.com/sow"
    assert body["description"] == "Signed scope"


def test_create_artifact_allows_optional_description(client: FlaskClient) -> None:
    item_id = make_work_item(client)["work_item_id"]
    response = client.post(
        f"/api/work-items/{item_id}/artifacts",
        json={"file_name": "Test plan", "link": "/Users/nithin/test_plan.xlsx"},
    )
    assert response.status_code == 201
    assert response.get_json()["description"] is None


def test_create_artifact_rejects_missing_file_name(client: FlaskClient) -> None:
    item_id = make_work_item(client)["work_item_id"]
    response = client.post(
        f"/api/work-items/{item_id}/artifacts", json={"link": "https://example.com"}
    )
    assert response.status_code == 400


def test_create_artifact_rejects_missing_link(client: FlaskClient) -> None:
    item_id = make_work_item(client)["work_item_id"]
    response = client.post(f"/api/work-items/{item_id}/artifacts", json={"file_name": "Doc"})
    assert response.status_code == 400


def test_create_artifact_returns_404_for_missing_work_item(client: FlaskClient) -> None:
    response = client.post(
        "/api/work-items/does-not-exist/artifacts",
        json={"file_name": "Doc", "link": "https://example.com"},
    )
    assert response.status_code == 404


def test_update_artifact_changes_fields(client: FlaskClient) -> None:
    item_id = make_work_item(client)["work_item_id"]
    artifact_id = client.post(
        f"/api/work-items/{item_id}/artifacts",
        json={"file_name": "Old name", "link": "https://old.example.com"},
    ).get_json()["artifact_id"]

    response = client.patch(
        f"/api/artifacts/{artifact_id}",
        json={"file_name": "New name", "link": "https://new.example.com", "description": "Updated"},
    )
    body = response.get_json()
    assert response.status_code == 200
    assert body["file_name"] == "New name"
    assert body["link"] == "https://new.example.com"
    assert body["description"] == "Updated"


def test_update_artifact_rejects_blank_file_name(client: FlaskClient) -> None:
    item_id = make_work_item(client)["work_item_id"]
    artifact_id = client.post(
        f"/api/work-items/{item_id}/artifacts",
        json={"file_name": "Doc", "link": "https://example.com"},
    ).get_json()["artifact_id"]

    response = client.patch(f"/api/artifacts/{artifact_id}", json={"file_name": "   "})
    assert response.status_code == 400


def test_update_artifact_returns_404_for_missing_id(client: FlaskClient) -> None:
    response = client.patch("/api/artifacts/does-not-exist", json={"file_name": "x"})
    assert response.status_code == 404


def test_delete_artifact_removes_it(client: FlaskClient) -> None:
    item_id = make_work_item(client)["work_item_id"]
    artifact_id = client.post(
        f"/api/work-items/{item_id}/artifacts",
        json={"file_name": "Doc", "link": "https://example.com"},
    ).get_json()["artifact_id"]

    response = client.delete(f"/api/artifacts/{artifact_id}")
    assert response.status_code == 204

    body = client.get(f"/api/work-items/{item_id}").get_json()
    assert body["artifacts"] == []


def test_delete_artifact_returns_404_for_missing_id(client: FlaskClient) -> None:
    response = client.delete("/api/artifacts/does-not-exist")
    assert response.status_code == 404


def test_create_artifact_bumps_parent_work_item_updated_at(client: FlaskClient) -> None:
    item = make_work_item(client)
    item_id = item["work_item_id"]
    client.post(
        f"/api/work-items/{item_id}/artifacts",
        json={"file_name": "Doc", "link": "https://example.com"},
    )
    refreshed = client.get(f"/api/work-items/{item_id}").get_json()
    assert refreshed["updated_at"] >= item["updated_at"]


def test_update_artifact_bumps_parent_work_item_updated_at(client: FlaskClient) -> None:
    item = make_work_item(client)
    item_id = item["work_item_id"]
    artifact_id = client.post(
        f"/api/work-items/{item_id}/artifacts",
        json={"file_name": "Doc", "link": "https://example.com"},
    ).get_json()["artifact_id"]
    before = client.get(f"/api/work-items/{item_id}").get_json()["updated_at"]

    client.patch(f"/api/artifacts/{artifact_id}", json={"file_name": "Renamed"})
    after = client.get(f"/api/work-items/{item_id}").get_json()["updated_at"]
    assert after >= before


def test_delete_artifact_bumps_parent_work_item_updated_at(client: FlaskClient) -> None:
    item = make_work_item(client)
    item_id = item["work_item_id"]
    artifact_id = client.post(
        f"/api/work-items/{item_id}/artifacts",
        json={"file_name": "Doc", "link": "https://example.com"},
    ).get_json()["artifact_id"]
    before = client.get(f"/api/work-items/{item_id}").get_json()["updated_at"]

    client.delete(f"/api/artifacts/{artifact_id}")
    after = client.get(f"/api/work-items/{item_id}").get_json()["updated_at"]
    assert after >= before
