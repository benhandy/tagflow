from types import SimpleNamespace
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient

from core.deps import get_current_user
from database import get_db
from main import app, limiter
from models import UserRole
from services.openai_client import AIConfigurationError


async def override_database():
    class FakeDatabase:
        async def scalar(self, _statement):
            return SimpleNamespace()

    yield FakeDatabase()


async def override_user():
    return SimpleNamespace(role=UserRole.ADMIN)


@pytest.mark.parametrize(
    "document_ids",
    [
        [],
        ["not-a-uuid"],
        [str(uuid4()) for _ in range(21)],
    ],
)
def test_ai_batch_validates_uuid_list_and_maximum_size(
    monkeypatch, document_ids
) -> None:
    monkeypatch.setitem(app.dependency_overrides, get_db, override_database)
    monkeypatch.setitem(app.dependency_overrides, get_current_user, override_user)

    with TestClient(app) as client:
        response = client.post(
            "/api/annotations/batch/00000000-0000-0000-0000-000000000001",
            json=document_ids,
        )

    error = response.json()["error"]
    assert response.status_code == 422
    assert error["code"] == "validation_error"
    assert error["details"]


def test_ai_batch_rate_limit_is_per_client_and_uses_standard_error_shape(
    monkeypatch,
) -> None:
    def no_openai_key():
        raise AIConfigurationError("AI provider is not configured")

    monkeypatch.setitem(app.dependency_overrides, get_db, override_database)
    monkeypatch.setitem(app.dependency_overrides, get_current_user, override_user)
    monkeypatch.setattr("main.get_openai_client", no_openai_key)
    limiter.reset()

    try:
        with TestClient(app) as client:
            responses = [
                client.post(
                    "/api/annotations/batch/00000000-0000-0000-0000-000000000001",
                    json=[str(uuid4())],
                )
                for _ in range(11)
            ]
    finally:
        limiter.reset()

    assert all(response.status_code == 503 for response in responses[:10])
    rate_limited = responses[10]
    assert rate_limited.status_code == 429
    assert rate_limited.json()["error"]["code"] == "rate_limited"
    assert (
        rate_limited.json()["error"]["request_id"]
        == rate_limited.headers["X-Request-ID"]
    )
