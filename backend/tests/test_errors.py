from fastapi.testclient import TestClient

from core.deps import get_current_user
from database import get_db
from main import app


def test_server_error_does_not_expose_exception_text(monkeypatch) -> None:
    class FailingDatabase:
        def add(self, _item) -> None:
            pass

        async def commit(self) -> None:
            raise RuntimeError("private database connection detail")

    async def override_database():
        yield FailingDatabase()

    async def override_user():
        return type("TestUser", (), {"id": "test-user-id"})()

    monkeypatch.setitem(app.dependency_overrides, get_db, override_database)
    monkeypatch.setitem(app.dependency_overrides, get_current_user, override_user)

    with TestClient(app) as client:
        response = client.post("/api/projects", json={"name": "Synthetic project"})

    error = response.json()["error"]
    assert response.status_code == 500
    assert error["code"] == "internal_error"
    assert error["message"] == "Internal server error"
    assert error["details"] == []
    assert error["request_id"] == response.headers["X-Request-ID"]
    assert "private database connection detail" not in response.text


def test_validation_error_omits_submitted_input_values() -> None:
    with TestClient(app) as client:
        response = client.post(
            "/api/v1/auth/signup",
            json={"email": "ben@example.test", "password": {"private": "value"}},
        )

    error = response.json()["error"]
    assert response.status_code == 422
    assert error["code"] == "validation_error"
    assert error["message"] == "Request validation failed"
    assert error["request_id"] == response.headers["X-Request-ID"]
    assert error["details"]
    assert "private" not in response.text
    assert "value" not in response.text
