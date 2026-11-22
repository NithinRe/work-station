"""Host header allowlist (D51 follow-up: DNS rebinding). A malicious web page
open in the browser could otherwise script a request to 127.0.0.1:5000 using
its own attacker-controlled Host header; rejecting any Host outside the
allowlist closes that off. Verified against installed Flask 3.1.3: an
untrusted Host raises werkzeug's SecurityError (a subclass of BadRequest),
which the app's existing HTTPException handler already turns into JSON."""

from __future__ import annotations

from flask.testing import FlaskClient


def test_untrusted_host_header_is_rejected(client: FlaskClient) -> None:
    response = client.get("/api/work-items", headers={"Host": "evil.example"})
    assert response.status_code == 400
    assert "not trusted" in response.get_json()["error"]


def test_localhost_host_header_is_trusted(client: FlaskClient) -> None:
    response = client.get("/api/work-items", headers={"Host": "localhost:5000"})
    assert response.status_code == 200


def test_loopback_ip_host_header_is_trusted(client: FlaskClient) -> None:
    response = client.get("/api/work-items", headers={"Host": "127.0.0.1:5000"})
    assert response.status_code == 200
