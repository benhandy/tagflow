import os
import uuid
from types import SimpleNamespace

import pytest
from fastapi.testclient import TestClient

from main import app


@pytest.mark.skipif(
    os.getenv("TAGFLOW_RUN_DB_TESTS") != "1",
    reason="requires the isolated PostgreSQL service configured in CI",
)
def test_signup_manual_annotation_and_mocked_ai_work_without_provider_key(
    monkeypatch,
) -> None:
    email = f"annotator-{uuid.uuid4().hex}@example.test"
    password = "temporary-test-password"

    with TestClient(app) as client:
        signup = client.post(
            "/api/v1/auth/signup",
            json={"email": email, "password": password, "name": "Test Annotator"},
        )
        assert signup.status_code == 200
        token = signup.json()["access_token"]
        headers = {"Authorization": f"Bearer {token}"}

        project = client.post(
            "/api/projects",
            headers=headers,
            json={
                "name": f"Synthetic {uuid.uuid4().hex[:8]}",
                "description": "Automated test project",
                "schema": {"type": "entity_recognition", "labels": ["PERSON"]},
            },
        )
        assert project.status_code == 200
        project_id = project.json()["id"]

        upload = client.post(
            f"/api/projects/{project_id}/documents/batch",
            headers=headers,
            files=[
                (
                    "files",
                    ("sample.txt", b"Avery Lane lives in Providence.", "text/plain"),
                )
            ],
        )
        assert upload.status_code == 200

        documents = client.get(f"/api/projects/{project_id}/documents", headers=headers)
        assert documents.status_code == 200
        document_id = documents.json()[0]["id"]
        annotation = {
            "start": 0,
            "end": 10,
            "text": "Avery Lane",
            "label": "PERSON",
            "confidence": 1.0,
        }

        saved = client.put(
            f"/api/documents/{document_id}/annotations",
            headers=headers,
            json=[annotation],
        )
        assert saved.status_code == 200
        loaded = client.get(
            f"/api/documents/{document_id}/annotations", headers=headers
        )
        assert loaded.status_code == 200
        assert loaded.json()[0]["content"] == [annotation]

        ai_result = client.post(
            f"/api/annotations/batch/{project_id}",
            headers=headers,
            json=[document_id],
            params={"model": "gpt-3.5-turbo"},
        )
        assert ai_result.status_code == 503
        ai_error = ai_result.json()["error"]
        assert ai_error["code"] == "ai_not_configured"
        assert "OPENAI_API_KEY" in ai_error["message"]
        assert ai_error["request_id"] == ai_result.headers["X-Request-ID"]

        class FakeCompletions:
            async def create(self, **_kwargs):
                return SimpleNamespace(
                    choices=[
                        SimpleNamespace(
                            message=SimpleNamespace(
                                content=(
                                    '{"entities":[{"text":"Avery Lane",'
                                    '"label":"PERSON","start":0,"end":10,'
                                    '"confidence":0.95}]}'
                                )
                            )
                        )
                    ]
                )

        fake_client = SimpleNamespace(
            chat=SimpleNamespace(completions=FakeCompletions())
        )
        monkeypatch.setattr("main.get_openai_client", lambda: fake_client)
        monkeypatch.setattr(
            "services.ai_annotation_service.get_openai_client",
            lambda: fake_client,
        )
        mocked_ai_result = client.post(
            f"/api/annotations/batch/{project_id}",
            headers=headers,
            json=[document_id],
            params={"model": "gpt-3.5-turbo"},
        )
        assert mocked_ai_result.status_code == 200
        assert (
            mocked_ai_result.json()["annotations"][0]["content"]["entities"][0]["label"]
            == "PERSON"
        )
