"""API 기본 구조 확인: 라우터 등록, 상태 확인, 공통 오류 형식(backend.md §3.7)."""

from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


def test_health() -> None:
    assert client.get("/api/v1/health").json() == {"status": "ok", "db": "ok"}


def test_all_endpoints_registered() -> None:
    routes = {(m, p) for p, ops in app.openapi()["paths"].items() for m in ops}
    expected = {
        ("post", "/api/v1/calculations/preview"),
        ("post", "/api/v1/calculations"),
        ("get", "/api/v1/calculations"),
        ("get", "/api/v1/calculations/{calculation_id}"),
        ("patch", "/api/v1/calculations/{calculation_id}"),
        ("delete", "/api/v1/calculations/{calculation_id}"),
        ("get", "/api/v1/tax-rules"),
        ("get", "/api/v1/tax-rules/current"),
        ("get", "/api/v1/regulated-areas/regions"),
        ("get", "/api/v1/regulated-areas/check"),
        ("get", "/api/v1/health"),
    }
    assert expected <= routes


def test_validation_error_format() -> None:
    body = client.post("/api/v1/calculations/preview", json={}).json()
    assert body["error"]["code"] == "VALIDATION_ERROR"
    assert {"field": "asset_type", "message": "Field required"} in body["error"]["details"]


def test_not_implemented_format() -> None:
    r = client.get("/api/v1/tax-rules/current")
    assert r.status_code == 501
    assert r.json()["error"]["code"] == "NOT_IMPLEMENTED"


def test_not_found_format() -> None:
    r = client.get("/api/v1/does-not-exist")
    assert r.status_code == 404
    assert r.json()["error"]["code"] == "NOT_FOUND"
