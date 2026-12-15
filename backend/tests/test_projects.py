import asyncio
import os
import uuid

import psycopg2
import pytest
from fastapi.testclient import TestClient
from psycopg2.extras import Json

from core.config import settings
from database import engine
from main import app


def _upload_document(client: TestClient, project_id: str, headers: dict) -> str:
    response = client.post(
        f"/api/projects/{project_id}/documents",
        headers=headers,
        files={"file": ("sample.txt", b"Example text", "text/plain")},
    )
    assert response.status_code == 201
    return response.json()["id"]


def _assert_document_access(
    client: TestClient, project_id: str, document_id: str, headers: dict
) -> None:
    document_url = f"/api/documents/{document_id}"
    listed = client.get(f"/api/projects/{project_id}/documents", headers=headers)
    assert listed.status_code == 200
    assert document_id in {document["id"] for document in listed.json()}
    assert client.get(document_url, headers=headers).status_code == 200

    spans = [
        {"text": "Example", "label": "PERSON", "start": 0, "end": 7, "confidence": 1}
    ]
    annotations_url = f"{document_url}/annotations"
    saved = client.put(annotations_url, headers=headers, json=spans)
    assert saved.status_code == 200
    loaded = client.get(annotations_url, headers=headers)
    assert loaded.status_code == 200
    assert [row["content"] for row in loaded.json()] == [spans]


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
def test_annotation_save_is_source_checked_and_atomic() -> None:
    with TestClient(app) as client:
        signup = client.post(
            "/api/v1/auth/signup",
            json={
                "email": f"span-review-{uuid.uuid4().hex}@example.test",
                "password": "temporary-test-password",
                "name": "Span Reviewer",
            },
        )
        assert signup.status_code == 200
        headers = {"Authorization": f"Bearer {signup.json()['access_token']}"}
        project = client.post(
            "/api/projects", headers=headers, json={"name": "Span validation"}
        )
        assert project.status_code == 200
        project_id = project.json()["id"]
        document = client.post(
            f"/api/projects/{project_id}/documents",
            headers=headers,
            files={"file": ("unicode.txt", "😀ab old".encode(), "text/plain")},
        )
        assert document.status_code == 201
        document_path = f"/api/documents/{document.json()['id']}"
        annotations_path = f"{document_path}/annotations"
        dataset_path = f"/api/projects/{project_id}/annotations"

        def span(excerpt: str, start: int, end: int) -> dict:
            return {
                "text": excerpt,
                "label": "Example",
                "start": start,
                "end": end,
                "confidence": 1,
            }

        # The emoji takes two UTF-16 code units. These first two spans are adjacent.
        initial = [span("a", 2, 3), span("b", 3, 4), span("old", 5, 8)]
        accepted = client.put(annotations_path, headers=headers, json=initial)
        assert accepted.status_code == 200
        before = client.get(annotations_path, headers=headers).json()
        assert [row["content"] for row in before] == [initial]

        for candidate, code in (
            ([initial[0], span("b", 2, 3)], "annotation_span_invalid"),
            ([initial[0], span("old", 5, 9)], "annotation_span_invalid"),
            ([span("a", 1, 2)], "annotation_span_invalid"),
            ([span("ab", 2, 4), span("b ", 3, 5)], "annotation_overlap"),
            ([span("ab", 2, 4), span("b", 3, 4)], "annotation_overlap"),
        ):
            rejected = client.put(annotations_path, headers=headers, json=candidate)
            assert rejected.status_code == 422
            assert rejected.json()["error"]["code"] == code
            assert client.get(annotations_path, headers=headers).json() == before

        # Changing this synthetic document makes one saved span stale.
        changed = client.put(
            document_path, headers=headers, params={"content": "😀ab new"}
        )
        assert changed.status_code == 200
        dataset = client.get(dataset_path, headers=headers)
        assert dataset.status_code == 200
        assert dataset.json()["skipped"] == 1
        assert [
            (row["excerpt"], row["start"], row["end"])
            for row in dataset.json()["annotations"]
        ] == [("a", 2, 3), ("b", 3, 4)]
        assert client.get(annotations_path, headers=headers).json() == before


@pytest.mark.skipif(
    os.getenv("TAGFLOW_RUN_DB_TESTS") != "1",
    reason="requires the isolated PostgreSQL test database",
)
def test_annotation_revisions_cover_sequential_saves_and_empty_sets() -> None:
    with TestClient(app) as client:
        signup = client.post(
            "/api/v1/auth/signup",
            json={
                "email": f"revision-{uuid.uuid4().hex}@example.test",
                "password": "temporary-test-password",
                "name": "Annotation Reviewer",
            },
        )
        assert signup.status_code == 200
        headers = {"Authorization": f"Bearer {signup.json()['access_token']}"}
        project = client.post(
            "/api/projects", headers=headers, json={"name": "Revision test"}
        )
        assert project.status_code == 200
        document_id = _upload_document(client, project.json()["id"], headers)
        path = f"/api/documents/{document_id}/annotations"
        revision_header = "X-Annotation-Revision"

        initial = client.get(path, headers=headers)
        assert initial.json() == []
        initial_revision = initial.headers[revision_header]
        first = {
            "text": "Example",
            "label": "positive",
            "start": 0,
            "end": 7,
            "confidence": 1,
        }
        second = {**first, "label": "neutral"}

        origin = "http://localhost:3000"

        def save(revision, annotations):
            return client.put(
                path,
                headers={**headers, revision_header: revision, "Origin": origin},
                json=annotations,
            )

        assert save(initial_revision, [first]).status_code == 200
        current = client.get(path, headers=headers)
        assert current.headers[revision_header] != initial_revision
        stale = save(initial_revision, [second])
        assert stale.status_code == 409
        assert stale.headers["Access-Control-Allow-Origin"] == origin
        assert stale.json()["error"]["code"] == "annotation_revision_conflict"
        assert client.get(path, headers=headers).json() == current.json()

        assert save(current.headers[revision_header], [second]).status_code == 200
        edited = client.get(path, headers=headers)
        assert [row["content"] for row in edited.json()] == [[second]]
        assert edited.headers[revision_header] != current.headers[revision_header]

        cleared = client.put(path, headers=headers, json=[])
        assert cleared.status_code == 200  # Existing API clients may omit the revision.
        empty = client.get(path, headers=headers)
        assert empty.json() == []
        assert empty.headers[revision_header] not in {
            initial_revision,
            edited.headers[revision_header],
        }
        assert save(initial_revision, [first]).status_code == 409
        assert save(edited.headers[revision_header], [second]).status_code == 409
        assert client.get(path, headers=headers).json() == []
        assert save(empty.headers[revision_header], [first]).status_code == 200

        before_source_edit = client.get(path, headers=headers)
        changed = client.put(
            f"/api/documents/{document_id}",
            headers=headers,
            params={"content": "Example edited"},
        )
        assert changed.status_code == 200
        assert (
            save(before_source_edit.headers[revision_header], [second]).status_code
            == 409
        )
        assert client.get(path, headers=headers).json() == before_source_edit.json()


@pytest.mark.skipif(
    os.getenv("TAGFLOW_RUN_DB_TESTS") != "1",
    reason="requires the isolated PostgreSQL test database",
)
def test_legacy_batch_upload_limits_are_atomic(monkeypatch) -> None:
    monkeypatch.setattr("main.MAX_TEXT_UPLOAD_BYTES", 4)
    monkeypatch.setattr(settings, "MAX_UPLOAD_SIZE", 7)

    with TestClient(app) as client:
        signup = client.post(
            "/api/v1/auth/signup",
            json={
                "email": f"batch-review-{uuid.uuid4().hex}@example.test",
                "password": "temporary-test-password",
                "name": "Batch Reviewer",
            },
        )
        assert signup.status_code == 200
        headers = {"Authorization": f"Bearer {signup.json()['access_token']}"}
        project = client.post(
            "/api/projects", headers=headers, json={"name": "Batch boundaries"}
        )
        assert project.status_code == 200
        documents_path = f"/api/projects/{project.json()['id']}/documents"

        def upload(*contents: bytes):
            return client.post(
                f"{documents_path}/batch",
                headers=headers,
                files=[
                    ("files", (f"sample-{index}.txt", content, "text/plain"))
                    for index, content in enumerate(contents)
                ],
            )

        def uploaded_documents():
            response = client.get(documents_path, headers=headers)
            assert response.status_code == 200
            return {row["id"]: row["content"] for row in response.json()}

        # The first file is exactly at its limit. Together, both files are
        # exactly at the batch limit because the accent occupies two bytes.
        accepted = upload(b"abcd", "éx".encode())
        assert accepted.status_code == 200
        assert accepted.json() == {"message": "Successfully uploaded 2 documents"}
        before = uploaded_documents()
        assert sorted(before.values()) == ["abcd", "éx"]

        for contents, status, code in (
            ((b"a", b"12345"), 413, "upload_file_too_large"),
            ((b"abcd", "éxy".encode()), 413, "upload_batch_too_large"),
            ((b"ok", bytes([255])), 422, "upload_file_invalid_utf8"),
        ):
            rejected = upload(*contents)
            assert rejected.status_code == status
            assert rejected.json()["error"]["code"] == code
            assert uploaded_documents() == before


@pytest.mark.skipif(
    os.getenv("TAGFLOW_RUN_DB_TESTS") != "1",
    reason="requires the isolated PostgreSQL test database",
)
def test_project_creation_validation_and_ownership() -> None:
    password = "temporary-test-password"

    with TestClient(app) as client:
        unauthenticated = client.post("/api/projects", json={"name": "Example"})
        assert unauthenticated.status_code == 401
        assert unauthenticated.json()["error"]["code"] == "unauthorized"

        owner_signup = client.post(
            "/api/v1/auth/signup",
            json={
                "email": f"project-owner-{uuid.uuid4().hex}@example.test",
                "password": password,
                "name": "Project Owner",
            },
        )
        assert owner_signup.status_code == 200
        owner_headers = {
            "Authorization": f"Bearer {owner_signup.json()['access_token']}"
        }

        for invalid_name in ("   ", "x" * 101, None):
            invalid = client.post(
                "/api/projects",
                headers=owner_headers,
                json={"name": invalid_name},
            )
            assert invalid.status_code == 422
            assert invalid.json()["error"]["code"] == "project_name_invalid"

        maximum_name = client.post(
            "/api/projects",
            headers=owner_headers,
            json={"name": "x" * 100},
        )
        assert maximum_name.status_code == 200
        assert len(maximum_name.json()["name"]) == 100

        created = client.post(
            "/api/projects",
            headers=owner_headers,
            json={"name": "  First project  "},
        )
        assert created.status_code == 200
        project = created.json()
        assert project["name"] == "First project"
        project_id = project["id"]

        owner_projects = client.get("/api/projects", headers=owner_headers)
        assert owner_projects.status_code == 200
        assert project_id in {item["id"] for item in owner_projects.json()}
        assert (
            client.get(f"/api/projects/{project_id}", headers=owner_headers).status_code
            == 200
        )

        other_email = f"other-user-{uuid.uuid4().hex}@example.test"
        other_signup = client.post(
            "/api/v1/auth/signup",
            json={
                "email": other_email,
                "password": password,
                "name": "Other User",
            },
        )
        assert other_signup.status_code == 200
        other_headers = {
            "Authorization": f"Bearer {other_signup.json()['access_token']}"
        }

        other_projects = client.get("/api/projects", headers=other_headers)
        assert other_projects.status_code == 200
        assert project_id not in {item["id"] for item in other_projects.json()}
        assert (
            client.get(f"/api/projects/{project_id}", headers=other_headers).status_code
            == 404
        )

        document_id = _upload_document(client, project_id, owner_headers)
        _assert_document_access(client, project_id, document_id, owner_headers)
        document_url = f"/api/documents/{document_id}"
        annotations_url = f"{document_url}/annotations"
        before = client.get(annotations_url, headers=owner_headers).json()
        rejected = [
            client.get(f"/api/projects/{project_id}/documents", headers=other_headers),
            client.get(
                f"/api/projects/{project_id}/annotations", headers=other_headers
            ),
            client.get(document_url, headers=other_headers),
            client.get(annotations_url, headers=other_headers),
            client.put(annotations_url, headers=other_headers, json=[]),
            client.put(document_url, headers=other_headers, params={"content": "Edit"}),
            client.post(
                f"/api/projects/{project_id}/documents/batch",
                headers=other_headers,
                files={"files": ("sample.txt", b"Example text", "text/plain")},
            ),
            client.post(
                f"/api/annotations/batch/{project_id}",
                headers=other_headers,
                json=[document_id],
            ),
        ]
        for response in rejected:
            assert response.status_code == 404
            assert response.json()["error"]["code"] == "not_found"
        assert client.get(annotations_url, headers=owner_headers).json() == before
        assert client.get(document_url, headers=owner_headers).json()["content"] == (
            "Example text"
        )

        with psycopg2.connect(
            host=os.environ["POSTGRES_SERVER"],
            port=os.environ["POSTGRES_PORT"],
            user=os.environ["POSTGRES_USER"],
            password=os.environ["POSTGRES_PASSWORD"],
            dbname=os.environ["POSTGRES_DB"],
        ) as connection:
            with connection.cursor() as cursor:
                cursor.execute(
                    "UPDATE users SET role = 'ADMIN' WHERE email = %s", (other_email,)
                )

        _assert_document_access(client, project_id, document_id, other_headers)
        admin_project = client.post(
            "/api/projects",
            headers=other_headers,
            json={"name": "Admin shared project"},
        )
        assert admin_project.status_code == 200
        admin_project_id = admin_project.json()["id"]
        assert admin_project_id in {
            item["id"]
            for item in client.get("/api/projects", headers=owner_headers).json()
        }
        assert (
            client.get(
                f"/api/projects/{admin_project_id}", headers=owner_headers
            ).status_code
            == 200
        )
        shared_document_id = _upload_document(client, admin_project_id, other_headers)
        _assert_document_access(
            client, admin_project_id, shared_document_id, owner_headers
        )

        legacy_project_id = uuid.uuid4()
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
                    INSERT INTO projects
                        (id, name, description, schema, created_by, created_at, updated_at)
                    VALUES (%s, %s, %s, %s, NULL, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
                    """,
                    (
                        str(legacy_project_id),
                        "Legacy unowned project",
                        "Compatibility test row",
                        Json({"type": "text_classification", "labels": ["PERSON"]}),
                    ),
                )

        for headers in (owner_headers, other_headers):
            legacy_list = client.get("/api/projects", headers=headers)
            assert legacy_project_id.hex in {
                uuid.UUID(item["id"]).hex for item in legacy_list.json()
            }
            legacy_detail = client.get(
                f"/api/projects/{legacy_project_id}", headers=headers
            )
            assert legacy_detail.status_code == 200

        legacy_document_id = _upload_document(
            client, str(legacy_project_id), owner_headers
        )
        _assert_document_access(
            client, str(legacy_project_id), legacy_document_id, owner_headers
        )
