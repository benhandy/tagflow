from datetime import UTC, datetime, timedelta

import pytest
from fastapi.testclient import TestClient
from jose import JWTError, jwt
from pydantic import ValidationError

from core.config import Settings, load_settings, settings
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
    with pytest.raises(ValidationError):
        Settings(
            _env_file=None,
            SECRET_KEY="test-only-signing-key-with-32-characters",
            **{**database_settings, "POSTGRES_SERVER": "  "},
        )


def test_default_cors_origins_include_common_ipv4_loopback_ports(monkeypatch) -> None:
    monkeypatch.delenv("BACKEND_CORS_ORIGINS", raising=False)
    configured = Settings(
        _env_file=None,
        SECRET_KEY="test-only-signing-key-with-32-characters",
        POSTGRES_SERVER="localhost",
        POSTGRES_USER="tagflow_test",
        POSTGRES_PASSWORD="test-only-password",
        POSTGRES_DB="tagflow_test",
    )

    assert {
        "http://127.0.0.1:3000",
        "http://127.0.0.1:3001",
        "http://127.0.0.1:8080",
    }.issubset(configured.BACKEND_CORS_ORIGINS)


def test_startup_config_error_lists_missing_variables_without_values(
    monkeypatch, tmp_path
) -> None:
    monkeypatch.chdir(tmp_path)
    for name in (
        "SECRET_KEY",
        "POSTGRES_SERVER",
        "POSTGRES_USER",
        "POSTGRES_PASSWORD",
        "POSTGRES_DB",
    ):
        monkeypatch.delenv(name, raising=False)

    with pytest.raises(RuntimeError) as error:
        load_settings()

    message = str(error.value)
    assert "Invalid application configuration" in message
    assert "SECRET_KEY" in message
    assert "POSTGRES_SERVER" in message
    assert "POSTGRES_PASSWORD" in message
    assert "input_value" not in message


def test_redis_url_uses_environment_settings(monkeypatch, tmp_path) -> None:
    monkeypatch.chdir(tmp_path)
    monkeypatch.setenv("REDIS_HOST", "redis.example.test")
    monkeypatch.setenv("REDIS_PORT", "6381")

    assert load_settings().REDIS_URL == "redis://redis.example.test:6381/0"


def test_invalid_port_fails_startup_with_variable_name(monkeypatch, tmp_path) -> None:
    monkeypatch.chdir(tmp_path)
    monkeypatch.setenv("REDIS_PORT", "0")

    with pytest.raises(RuntimeError) as error:
        load_settings()

    assert "REDIS_PORT" in str(error.value)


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


def test_data_routes_require_authentication_and_legacy_routes_are_removed() -> None:
    with TestClient(app) as client:
        not_found = client.get("/config")
        assert not_found.status_code == 404
        assert not_found.json()["error"]["code"] == "not_found"
        unauthorized = client.get("/api/projects")
        assert unauthorized.status_code == 401
        assert unauthorized.json()["error"]["code"] == "unauthorized"
        assert (
            unauthorized.json()["error"]["request_id"]
            == unauthorized.headers["X-Request-ID"]
        )
        assert client.post("/api/annotate", json={}).status_code == 404
        assert client.post("/api/documents/example/annotate").status_code == 404
        assert client.get("/api/projects/example/stats").status_code == 404
        assert client.get("/test").status_code == 404
