# API route map

The frontend request wrapper is `front/src/services/api.ts`; batch AI requests also pass through `front/src/services/annotation.ts`. Authentication lives in `backend/api/v1/endpoints/auth.py`. The active project, document, and annotation handlers live in `backend/main.py`.

CI compares every active `/api/` route with this document.

## Routes used by the frontend

| Action | Method and path | Authentication | Implementation |
| --- | --- | --- | --- |
| Sign in | `POST /api/v1/auth/token` | No | `backend/api/v1/endpoints/auth.py` |
| Create account | `POST /api/v1/auth/signup` | No | `backend/api/v1/endpoints/auth.py` |
| List projects | `GET /api/projects` | Bearer token | `backend/main.py` |
| Create project | `POST /api/projects` | Bearer token | `backend/main.py` |
| Read project | `GET /api/projects/{project_id}` | Bearer token | `backend/main.py` |
| List saved project annotations | `GET /api/projects/{project_id}/annotations` | Bearer token and project visibility | `backend/main.py` |
| List project documents | `GET /api/projects/{project_id}/documents` | Bearer token | `backend/main.py` |
| Upload one text document | `POST /api/projects/{project_id}/documents` (multipart `file`; UTF-8 `.txt`, max 1 MiB) | Bearer token | `backend/main.py` |
| Upload documents | `POST /api/projects/{project_id}/documents/batch` (multipart `files`; UTF-8, max 1 MiB/file and 10 MiB combined by default) | Bearer token | `backend/main.py` |
| Read document | `GET /api/documents/{document_id}` | Bearer token | `backend/main.py` |
| Read annotations | `GET /api/documents/{document_id}/annotations` | Bearer token | `backend/main.py` |
| Save manual annotations | `PUT /api/documents/{document_id}/annotations` | Bearer token | `backend/main.py` |
| Request batch AI suggestions | `POST /api/annotations/batch/{project_id}` (1–20 document UUIDs) | Bearer token and OpenAI key | `backend/main.py` |

Legacy batch uploads accept UTF-8 file content up to 1 MiB per file and up to 10 MiB of combined file content by default (`MAX_UPLOAD_SIZE` in bytes). Both limits include the exact boundary. Over-limit batches return `413` with `upload_file_too_large` or `upload_batch_too_large`. Files that cannot be decoded as UTF-8 return `422` with `upload_file_invalid_utf8`. If any file fails these checks, the entire batch is rejected. FastAPI parses and can spool the multipart parts before the route runs. These limits bound reads and writes inside the handler. A proxy or ingress must enforce any limit on the raw HTTP body, including multipart overhead.

Manual annotation works without an OpenAI key. The batch AI endpoint returns `503` when no key is configured.

Document annotation records include `source` (`manual` or `ai`), `verified` (the stored verification flag), and `created_at` (UTC record time). Document status is `annotated` when a manual save exists. AI suggestions are listed separately in the annotator.

The annotation GET includes an opaque `X-Annotation-Revision` header, including for an empty annotation set. Send it back on PUT to get `409` (`annotation_revision_conflict`) if a newer save or document edit has occurred. Clients that omit the header retain last-write-wins behavior. Every successful save advances the revision, including a save that clears all manual annotations.

Project annotations are one row per human-saved span. `saved_at` is the UTC save time of the document's annotation set. Per-span timestamps would require a data-model change and aren't planned. Offsets are zero-based UTF-16 code units with an exclusive end. The response reports any unreadable manual entries in `skipped`.

API errors use a consistent `{ "error": { "code", "message", "request_id", "details" } }` envelope. Server errors omit exception text, and validation details omit submitted values.

Batch AI requests are rate-limited per client IP. The limiter is process-local; use shared storage before running multiple API workers. Configure trusted client IP handling before deploying behind a reverse proxy.

## Operational routes

| Purpose | Method and path | Authentication | Behavior |
| --- | --- | --- | --- |
| Liveness | `GET /health/live` | No | Confirms the API process is responding. |
| Readiness | `GET /health/ready` | No | Returns `503` until the database can answer a lightweight query. |

## Other active API routes

| Action | Method and path | Authentication | Implementation |
| --- | --- | --- | --- |
| Update document text | `PUT /api/documents/{document_id}` | Bearer token | `backend/main.py` |

## Cleanup notes

The frontend previously exposed methods for upload and annotation-verification paths that the backend did not implement. Upload now targets the existing batch-upload route; the unused non-existent methods were removed. The backend's unused single-document AI routes and placeholder stats and test routes were removed. Batch AI annotation is the single AI route used by the interface.

There are no duplicate active copies of the project or document handlers. If a future refactor moves those handlers out of `main.py`, update this table and the integration test in the same change.
