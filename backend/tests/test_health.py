from fastapi.testclient import TestClient

from database import get_db
from main import app


def test_liveness_does_not_depend_on_external_services() -> None:
    with TestClient(app) as client:
        response = client.get("/health/live")

    assert response.status_code == 200
    assert response.json() == {"status": "ok"}


def test_readiness_reports_database_failure_without_details(monkeypatch) -> None:
    class UnavailableDatabase:
        async def execute(self, _query):
            raise RuntimeError("private connection details")

    async def override_get_db():
        yield UnavailableDatabase()

    monkeypatch.setitem(app.dependency_overrides, get_db, override_get_db)
    with TestClient(app) as client:
        response = client.get("/health/ready")

    assert response.status_code == 503
    assert response.json() == {"status": "not_ready"}
    assert "private connection details" not in response.text


def test_readiness_returns_ready_when_database_probe_succeeds(monkeypatch) -> None:
    class AvailableDatabase:
        async def execute(self, _query):
            return None

    async def override_get_db():
        yield AvailableDatabase()

    monkeypatch.setitem(app.dependency_overrides, get_db, override_get_db)
    with TestClient(app) as client:
        response = client.get("/health/ready")

    assert response.status_code == 200
    assert response.json() == {"status": "ready"}
