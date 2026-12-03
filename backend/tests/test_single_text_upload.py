import asyncio
import os
import uuid

import psycopg2
import pytest
from fastapi.testclient import TestClient

from database import engine
from main import MAX_TEXT_UPLOAD_BYTES, app


@pytest.fixture(autouse=True)
def dispose_async_engine_between_test_client_loops():
    # TestClient creates a new event loop per context; don't reuse asyncpg
    # connections pooled by another test's loop.
    asyncio.run(engine.dispose())
    yield
    asyncio.run(engine.dispose())


@pytest.mark.skipif(
    os.getenv("TAGFLOW_RUN_DB_TESTS") != "1",
    reason="requires the isolated PostgreSQL test database",
)
def test_single_text_upload_contract() -> None:
    password = "temporary-test-password"

    with TestClient(app) as client:
        owner_signup = client.post(
            "/api/v1/auth/signup",
            json={
                "email": f"upload-owner-{uuid.uuid4().hex}@example.test",
                "password": password,
                "name": "Upload Owner",
            },
        )
        assert owner_signup.status_code == 200
        owner_headers = {
            "Authorization": f"Bearer {owner_signup.json()['access_token']}"
        }
        project_response = client.post(
            "/api/projects",
            headers=owner_headers,
            json={"name": "Upload test project"},
        )
        assert project_response.status_code == 200
        project_id = project_response.json()["id"]

        other_signup = client.post(
            "/api/v1/auth/signup",
            json={
                "email": f"upload-other-{uuid.uuid4().hex}@example.test",
                "password": password,
                "name": "Other User",
            },
        )
        assert other_signup.status_code == 200
        other_headers = {
            "Authorization": f"Bearer {other_signup.json()['access_token']}"
        }

        success = client.post(
            f"/api/projects/{project_id}/documents",
            headers=owner_headers,
            files={"file": ("  sample.txt  ", b"hello", "text/plain")},
        )
        assert success.status_code == 201
        created_document = success.json()
        assert uuid.UUID(created_document["id"])
        assert created_document["project_id"] == project_id
        assert created_document["filename"] == "sample.txt"
        assert created_document["status"] == "pending"

        at_limit = client.post(
            f"/api/projects/{project_id}/documents",
            headers=owner_headers,
            files={
                "file": ("at-limit.txt", b"x" * MAX_TEXT_UPLOAD_BYTES, "text/plain")
            },
        )
        assert at_limit.status_code == 201
        assert at_limit.json()["filename"] == "at-limit.txt"

        before_rejection = client.get(
            f"/api/projects/{project_id}/documents", headers=owner_headers
        ).json()
        oversized = client.post(
            f"/api/projects/{project_id}/documents",
            headers=owner_headers,
            files={
                "file": (
                    "too-large.txt",
                    b"x" * (MAX_TEXT_UPLOAD_BYTES + 1),
                    "text/plain",
                )
            },
        )
        assert oversized.status_code == 413
        assert oversized.json()["error"]["code"] == "upload_file_too_large"
        after_rejection = client.get(
            f"/api/projects/{project_id}/documents", headers=owner_headers
        ).json()
        assert [item["id"] for item in after_rejection] == [
            item["id"] for item in before_rejection
        ]

        invalid_utf8 = client.post(
            f"/api/projects/{project_id}/documents",
            headers=owner_headers,
            files={"file": ("invalid.txt", b"\xff", "text/plain")},
        )
        assert invalid_utf8.status_code == 422
        assert invalid_utf8.json()["error"]["code"] == "upload_file_invalid_utf8"

        for filename in ("../path.txt", "..\\path.txt", "bad\nname.txt"):
            bad_filename = client.post(
                f"/api/projects/{project_id}/documents",
                headers=owner_headers,
                files={"file": (filename, b"text", "text/plain")},
            )
            assert bad_filename.status_code == 422
            assert bad_filename.json()["error"]["code"] == "upload_filename_invalid"

        unsupported_extension = client.post(
            f"/api/projects/{project_id}/documents",
            headers=owner_headers,
            files={"file": ("notes.pdf", b"text", "text/plain")},
        )
        assert unsupported_extension.status_code == 415
        assert (
            unsupported_extension.json()["error"]["code"] == "upload_file_type_invalid"
        )

        unsupported_mime = client.post(
            f"/api/projects/{project_id}/documents",
            headers=owner_headers,
            files={"file": ("not-text.txt", b"text", "image/png")},
        )
        assert unsupported_mime.status_code == 415
        assert unsupported_mime.json()["error"]["code"] == "upload_file_mime_invalid"

        private_project_upload = client.post(
            f"/api/projects/{project_id}/documents",
            headers=other_headers,
            files={"file": ("other.txt", b"text", "text/plain")},
        )
        assert private_project_upload.status_code == 404
        assert private_project_upload.json()["error"]["code"] == "not_found"

        missing_project_upload = client.post(
            f"/api/projects/{uuid.uuid4()}/documents",
            headers=owner_headers,
            files={"file": ("missing.txt", b"text", "text/plain")},
        )
        assert missing_project_upload.status_code == 404
        assert missing_project_upload.json()["error"]["code"] == "not_found"

        legacy_document_id = uuid.uuid4()
        with psycopg2.connect(
            host=os.environ["POSTGRES_SERVER"],
            port=os.environ["POSTGRES_PORT"],
            user=os.environ["POSTGRES_USER"],
            password=os.environ["POSTGRES_PASSWORD"],
            dbname=os.environ["POSTGRES_DB"],
        ) as connection:
            with connection.cursor() as cursor:
                cursor.execute(
                    """
                    INSERT INTO documents (id, project_id, filename, content, status)
                    VALUES (%s, %s, NULL, %s, 'pending')
                    """,
                    (str(legacy_document_id), project_id, "legacy content"),
                )

        listed_documents = client.get(
            f"/api/projects/{project_id}/documents", headers=owner_headers
        )
        assert listed_documents.status_code == 200
        legacy_list_item = next(
            item
            for item in listed_documents.json()
            if item["id"] == str(legacy_document_id)
        )
        assert legacy_list_item["filename"] is None

        legacy_detail = client.get(
            f"/api/documents/{legacy_document_id}", headers=owner_headers
        )
        assert legacy_detail.status_code == 200
        assert "filename" in legacy_detail.json()
        assert legacy_detail.json()["filename"] is None
