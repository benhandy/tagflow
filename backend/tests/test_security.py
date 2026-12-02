from datetime import UTC, datetime, timedelta

import pytest
from fastapi.testclient import TestClient
from jose import JWTError, jwt
from pydantic import ValidationError

from core.config import Settings, settings
from core.security import create_access_token
from main import app
from services import openai_client


def test_secret_key_is_required_and_rejects_placeholders(monkeypatch) -> None:
    monkeypatch.delenv("SECRET_KEY", raising=False)
    database_settings = {
        "POSTGRES_SERVER": "localhost",
        "POSTGRES_USER": "tagflow_test",
        "POSTGRES_PASSWORD": "test-only-password",
        "POSTGRES_DB": "tagflow_test",
    }
    with pytest.raises(ValidationError):
        Settings(_env_file=None, **database_settings)
    with pytest.raises(ValidationError):
        Settings(
            _env_file=None,
            SECRET_KEY="replace-with-a-generated-secret-value-long-enough",
            **database_settings,
        )


def test_tokens_signed_with_an_old_key_are_rejected() -> None:
    old_token = jwt.encode(
        {
            "sub": "old-user@example.test",
            "exp": datetime.now(UTC) + timedelta(minutes=5),
        },
        "a-different-old-signing-key-with-more-than-32-characters",
        algorithm="HS256",
    )

    with pytest.raises(JWTError):
        jwt.decode(
            old_token, settings.SECRET_KEY.get_secret_value(), algorithms=["HS256"]
        )

    current_token = create_access_token({"sub": "current-user@example.test"})
    assert (
        jwt.decode(
            current_token,
            settings.SECRET_KEY.get_secret_value(),
            algorithms=["HS256"],
        )["sub"]
        == "current-user@example.test"
    )


def test_openai_is_optional_until_an_ai_endpoint_is_used(monkeypatch) -> None:
    monkeypatch.setattr(openai_client.settings, "OPENAI_API_KEY", None)

    with pytest.raises(openai_client.AIConfigurationError):
        openai_client.get_openai_client()


def test_sensitive_and_data_routes_require_authentication() -> None:
    with TestClient(app) as client:
        assert client.get("/config").status_code == 404
        assert client.get("/api/projects").status_code == 401
        assert (
            client.post(
                "/api/annotate",
                json={
                    "text": "synthetic",
                    "project_id": "00000000-0000-0000-0000-000000000000",
                },
            ).status_code
            == 401
        )
        assert (
            client.post(
                "/api/documents/00000000-0000-0000-0000-000000000000/annotate"
            ).status_code
            == 401
        )
