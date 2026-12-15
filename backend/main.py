from contextlib import asynccontextmanager
from datetime import UTC, datetime, timedelta
import unicodedata
from urllib.parse import unquote

from fastapi import (
    FastAPI,
    HTTPException,
    Depends,
    Body,
    UploadFile,
    File,
    Request,
    Header,
    Response,
)
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from starlette.exceptions import HTTPException as StarletteHTTPException
from openai import AuthenticationError
from sqlalchemy.ext.asyncio import AsyncSession
from database import get_db
from models import User, UserRole, Project, Document, Annotation
from sqlalchemy import delete, or_, select, true
from uuid import UUID
import uvicorn
from typing import Annotated, List
from slowapi import Limiter
from slowapi.errors import RateLimitExceeded
from slowapi.util import get_remote_address
from api.v1.api import api_router
from api.health import router as health_router
from core.config import settings
from core.logging import setup_logging, logger
from core.middleware import error_handler
from core.spans import read_source_span
from core.errors import (
    error_response,
    handle_http_exception,
    handle_rate_limit_exception,
    handle_validation_exception,
)
from core.logging import APIException
from services.ai_annotation_service import AIAnnotationService, AIAnnotationError
from core.deps import get_current_user
from services.openai_client import (
    AIConfigurationError,
    close_openai_client,
    get_openai_client,
)

MAX_PROJECT_NAME_LENGTH = 100
MAX_TEXT_UPLOAD_BYTES = 1024 * 1024
ALLOWED_TEXT_UPLOAD_CONTENT_TYPES = {"text/plain", "application/octet-stream"}
ANNOTATION_REVISION_HEADER = "X-Annotation-Revision"


def _annotation_revision(document_id: UUID, updated_at: datetime | None) -> str:
    revision = (
        updated_at.isoformat(timespec="microseconds") if updated_at else "initial"
    )
    return f"{document_id}:{revision}"


def _advance_document_revision(document: Document) -> None:
    updated_at = datetime.now(UTC).replace(tzinfo=None)
    if document.updated_at is not None:
        updated_at = max(updated_at, document.updated_at + timedelta(microseconds=1))
    document.updated_at = updated_at


def _visible_projects_to(current_user: User):
    if current_user.role == UserRole.ADMIN:
        return true()
    # Admin-created demo projects are shared; preserve null-owner legacy rows.
    return or_(
        Project.created_by == current_user.id,
        Project.created_by.is_(None),
        Project.created_by.in_(select(User.id).where(User.role == UserRole.ADMIN)),
    )


async def _require_visible_project(
    db: AsyncSession, project_id: str | UUID, current_user: User
) -> Project:
    try:
        project_key = UUID(str(project_id))
    except ValueError:
        raise HTTPException(status_code=404, detail="Project not found") from None
    project = await db.scalar(
        select(Project).where(
            Project.id == project_key, _visible_projects_to(current_user)
        )
    )
    if not project:
        raise HTTPException(status_code=404, detail="Project not found")
    return project


async def _require_visible_document(
    db: AsyncSession, document_id: str, current_user: User, *, for_update: bool = False
) -> Document:
    try:
        document_key = UUID(document_id)
    except ValueError:
        raise HTTPException(status_code=404, detail="Document not found") from None
    query = (
        select(Document)
        .join(Project, Document.project_id == Project.id)
        .where(Document.id == document_key, _visible_projects_to(current_user))
    )
    if for_update:
        query = query.with_for_update(of=Document)
    document = await db.scalar(query)
    if not document:
        raise HTTPException(status_code=404, detail="Document not found")
    return document


# setup logging
setup_logging()


@asynccontextmanager
async def lifespan(_: FastAPI):
    logger.info("Starting up TagFlow API")
    yield
    await close_openai_client()
    logger.info("Shutting down TagFlow API")


app = FastAPI(title=settings.PROJECT_NAME, version=settings.VERSION, lifespan=lifespan)
limiter = Limiter(key_func=get_remote_address, storage_uri="memory://")
app.state.limiter = limiter
app.add_exception_handler(StarletteHTTPException, handle_http_exception)
app.add_exception_handler(RequestValidationError, handle_validation_exception)
app.add_exception_handler(RateLimitExceeded, handle_rate_limit_exception)

# add CORS middleware
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.BACKEND_CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
    expose_headers=["X-Request-ID", ANNOTATION_REVISION_HEADER],
)


# add error handling middleware
@app.middleware("http")
async def middleware(request: Request, call_next):
    return await error_handler(request, call_next)


app.include_router(api_router, prefix=settings.API_V1_STR)
app.include_router(health_router, prefix="/health")


@app.get("/")
async def root():
    logger.info("Root endpoint accessed")
    return {"status": "online", "app": "TagFlow", "time": datetime.now(UTC).isoformat()}


@app.post("/api/projects")
async def create_project(
    project_data: dict = Body(...),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    raw_name = project_data.get("name")
    if not isinstance(raw_name, str):
        raise APIException(
            status_code=422,
            detail="Project name is required and must be 100 characters or fewer.",
            internal_code="project_name_invalid",
        )
    project_name = raw_name.strip()
    if not project_name or len(project_name) > MAX_PROJECT_NAME_LENGTH:
        raise APIException(
            status_code=422,
            detail="Project name must contain 1 to 100 non-whitespace characters.",
            internal_code="project_name_invalid",
        )

    try:
        # create default schema if none provided
        default_schema = {
            "type": "text_classification",
            "labels": ["positive", "negative", "neutral"],
            "multi_label": False,
        }

        new_project = Project(
            name=project_name,
            description=project_data.get("description", ""),
            schema=project_data.get("schema", default_schema),
            created_by=current_user.id,
        )

        db.add(new_project)
        await db.commit()
        await db.refresh(new_project)

        return {
            "id": str(new_project.id),
            "name": new_project.name,
            "description": new_project.description,
            "schema": new_project.schema,
            "created_at": new_project.created_at.isoformat(),
        }
    except Exception as e:
        logger.bind(event="project.create.failed").exception("Project creation failed")
        raise HTTPException(status_code=500, detail=str(e))


@app.get("/api/projects")
async def get_projects(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    try:
        result = await db.execute(
            select(Project).where(_visible_projects_to(current_user))
        )
        projects = result.scalars().all()
        return [
            {
                "id": str(p.id),
                "name": p.name,
                "description": p.description,
                "schema": p.schema,
                "created_at": p.created_at.isoformat(),
                "updated_at": p.updated_at.isoformat(),
            }
            for p in projects
        ]
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@app.get("/api/projects/{project_id}")
async def get_project(
    project_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    project = await _require_visible_project(db, project_id, current_user)
    return {
        "id": str(project.id),
        "name": project.name,
        "description": project.description,
        "schema": project.schema or {},
    }


@app.get("/api/projects/{project_id}/annotations")
async def get_project_annotations(
    project_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    project = await _require_visible_project(db, project_id, current_user)
    records = await db.execute(
        select(Annotation, Document.filename, Document.content)
        .join(Document, Annotation.document_id == Document.id)
        .where(Document.project_id == project.id, Annotation.model_version == "manual")
        .order_by(Document.filename, Document.id, Annotation.created_at, Annotation.id)
    )
    annotations = []
    skipped = 0
    for record, filename, source in records:
        if not isinstance(record.content, list):
            skipped += 1
            continue
        saved_at = record.created_at.replace(tzinfo=UTC) if record.created_at else None
        source_utf16 = source.encode("utf-16-le")
        for index, value in enumerate(record.content):
            span = read_source_span(value, source_utf16)
            if span is None:
                skipped += 1
                continue
            annotations.append(
                {
                    "id": f"{record.id}:{index}",
                    "document_id": record.document_id,
                    "document_name": filename,
                    "excerpt": span.text,
                    "label": span.label,
                    "start": span.start,
                    "end": span.end,
                    "confidence": span.confidence,
                    "source": "manual",
                    "saved_at": saved_at,
                }
            )
    return {"annotations": annotations, "skipped": skipped}


@app.get("/api/projects/{project_id}/documents")
async def get_project_documents(
    project_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    project = await _require_visible_project(db, project_id, current_user)
    result = await db.execute(select(Document).where(Document.project_id == project.id))
    documents = result.scalars().all()
    document_ids = [doc.id for doc in documents]
    annotated_ids = set()
    if document_ids:
        annotation_result = await db.execute(
            select(Annotation.document_id).where(
                Annotation.document_id.in_(document_ids),
                Annotation.model_version == "manual",
            )
        )
        annotated_ids = set(annotation_result.scalars().all())
    return [
        {
            "id": str(doc.id),
            "filename": doc.filename,
            "content": doc.content,
            "metadata": {
                "status": "annotated" if doc.id in annotated_ids else "pending"
            },
        }
        for doc in documents
    ]


@app.get("/api/documents/{document_id}")
async def get_document(
    document_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    document = await _require_visible_document(db, document_id, current_user)
    return {
        "id": str(document.id),
        "project_id": str(document.project_id),
        "filename": document.filename,
        "content": document.content,
    }


@app.get("/api/documents/{document_id}/annotations")
async def get_document_annotations(
    document_id: str,
    response: Response,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    document = await _require_visible_document(db, document_id, current_user)
    # Read the revision and annotations in one PostgreSQL statement snapshot.
    result = await db.execute(
        select(Document.updated_at, Annotation)
        .select_from(Document)
        .outerjoin(Annotation, Annotation.document_id == Document.id)
        .where(Document.id == document.id)
    )
    rows = result.all()
    if not rows:
        raise HTTPException(status_code=404, detail="Document not found")
    response.headers[ANNOTATION_REVISION_HEADER] = _annotation_revision(
        document.id, rows[0][0]
    )
    response.headers["Cache-Control"] = "no-store"
    return [
        {
            "id": ann.id,
            "content": ann.content,
            "source": "manual" if ann.model_version == "manual" else "ai",
            "verified": bool(ann.verified),
            "created_at": ann.created_at.replace(tzinfo=UTC)
            if ann.created_at
            else None,
        }
        for _, ann in rows
        if ann is not None
    ]


@app.put("/api/documents/{document_id}/annotations")
async def save_document_annotations(
    document_id: str,
    request: Request,
    annotations: List[dict] = Body(...),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
    revision: Annotated[str | None, Header(alias=ANNOTATION_REVISION_HEADER)] = None,
):
    document = await _require_visible_document(
        db, document_id, current_user, for_update=True
    )
    if revision is not None and revision != _annotation_revision(
        document.id, document.updated_at
    ):
        return error_response(
            request,
            status_code=409,
            code="annotation_revision_conflict",
            message="Annotations changed after you opened this document.",
        )
    source_utf16 = document.content.encode("utf-16-le")
    spans = []
    for value in annotations:
        span = read_source_span(value, source_utf16)
        if span is None:
            raise APIException(
                status_code=422,
                detail="An annotation has invalid offsets or does not match the document.",
                internal_code="annotation_span_invalid",
            )
        spans.append(span)
    ordered_spans = sorted(spans, key=lambda span: span.start)
    for previous, current in zip(ordered_spans, ordered_spans[1:]):
        if current.start < previous.end:
            raise APIException(
                status_code=422,
                detail="Annotations must not overlap.",
                internal_code="annotation_overlap",
            )

    await db.execute(
        delete(Annotation).where(
            Annotation.document_id == document.id,
            Annotation.model_version == "manual",
        )
    )
    if annotations:
        db.add(
            Annotation(
                document_id=document.id,
                content=annotations,
                model_version="manual",
                confidence_score=1.0,
            )
        )
    # Mark every successful save, including deletes and writes by older clients.
    _advance_document_revision(document)
    await db.commit()
    return {"annotations": annotations}


@app.post("/api/annotations/batch/{project_id}")
@limiter.limit(f"{settings.AI_REQUESTS_PER_MINUTE}/minute")
async def batch_annotate_documents(
    project_id: str,
    request: Request,
    document_ids: Annotated[list[UUID], Body(min_length=1, max_length=20)],
    model: str = "gpt-3.5-turbo",
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    if model not in {"gpt-3.5-turbo", "gpt-4"}:
        raise HTTPException(status_code=400, detail="Unsupported annotation model")

    project = await _require_visible_project(db, project_id, current_user)

    if not document_ids:
        raise HTTPException(status_code=400, detail="Select at least one document")

    try:
        get_openai_client()
    except AIConfigurationError as error:
        raise APIException(
            status_code=503,
            detail="AI suggestions are unavailable until OPENAI_API_KEY is configured.",
            internal_code="ai_not_configured",
        ) from error

    result = await db.execute(
        select(Document).where(
            Document.project_id == project.id,
            Document.id.in_(document_ids),
        )
    )
    documents = result.scalars().all()
    if not documents:
        raise HTTPException(status_code=404, detail="No matching documents found")

    service = AIAnnotationService(model)
    saved = []
    failures = []
    for document in documents:
        try:
            annotation = await service.annotate_document(document, project, db)
            row = Annotation(
                document_id=document.id,
                content=annotation,
                model_version=model,
                confidence_score=annotation.get("confidence", 0),
            )
            db.add(row)
            saved.append((document.id, annotation))
        except AuthenticationError as error:
            await db.rollback()
            raise APIException(
                status_code=502,
                detail="The configured OpenAI API key was rejected.",
                internal_code="ai_auth_failed",
            ) from error
        except AIAnnotationError:
            failures.append(document.id)

    await db.commit()
    return {
        "message": f"Annotated {len(saved)} of {len(documents)} documents",
        "annotations": [
            {"document_id": document_id, "content": content}
            for document_id, content in saved
        ],
        "failed_document_ids": failures,
    }


@app.put("/api/documents/{document_id}")
async def update_document(
    document_id: str,
    content: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    document = await _require_visible_document(
        db, document_id, current_user, for_update=True
    )

    if content != document.content:
        document.content = content
        _advance_document_revision(document)
    await db.commit()
    return {"message": "Document updated successfully"}


@app.post("/api/projects/{project_id}/documents", status_code=201)
async def upload_text_document(
    project_id: UUID,
    file: UploadFile = File(...),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    project = await _require_visible_project(db, project_id, current_user)

    try:
        incoming_filename = unquote(file.filename or "", errors="strict")
    except UnicodeDecodeError as error:
        raise APIException(
            status_code=422,
            detail="Filename must be valid UTF-8.",
            internal_code="upload_filename_invalid",
        ) from error
    filename = unicodedata.normalize("NFC", incoming_filename.strip())
    if (
        not filename
        or "/" in filename
        or "\\" in filename
        or any(unicodedata.category(char) == "Cc" for char in filename)
    ):
        raise APIException(
            status_code=422,
            detail="Filename must not contain path separators or control characters.",
            internal_code="upload_filename_invalid",
        )

    media_type = (file.content_type or "").split(";", 1)[0].strip().lower()
    if not filename.lower().endswith(".txt"):
        raise APIException(
            status_code=415,
            detail="Upload a .txt file.",
            internal_code="upload_file_type_invalid",
        )
    if media_type not in ALLOWED_TEXT_UPLOAD_CONTENT_TYPES:
        raise APIException(
            status_code=415,
            detail="Text files must use a plain-text content type.",
            internal_code="upload_file_mime_invalid",
        )

    content_bytes = await file.read(MAX_TEXT_UPLOAD_BYTES + 1)
    if len(content_bytes) > MAX_TEXT_UPLOAD_BYTES:
        raise APIException(
            status_code=413,
            detail="Text files must be 1 MiB or smaller.",
            internal_code="upload_file_too_large",
        )
    try:
        content = content_bytes.decode("utf-8")
    except UnicodeDecodeError as error:
        raise APIException(
            status_code=422,
            detail="Text file must be valid UTF-8.",
            internal_code="upload_file_invalid_utf8",
        ) from error

    document = Document(
        project_id=project.id,
        filename=filename,
        content=content,
        status="pending",
    )
    db.add(document)
    await db.commit()
    await db.refresh(document)
    return {
        "id": str(document.id),
        "project_id": str(document.project_id),
        "filename": document.filename,
        "status": document.status,
    }


@app.post("/api/projects/{project_id}/documents/batch")
async def upload_documents(
    project_id: str,
    request: Request,
    files: List[UploadFile] = File(...),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    project = await _require_visible_project(db, project_id, current_user)
    documents = []
    total_bytes = 0
    for file in files:
        content_bytes = await file.read(MAX_TEXT_UPLOAD_BYTES + 1)
        if len(content_bytes) > MAX_TEXT_UPLOAD_BYTES:
            return error_response(
                request,
                status_code=413,
                code="upload_file_too_large",
                message="Text files must be 1 MiB or smaller.",
            )

        total_bytes += len(content_bytes)
        if total_bytes > settings.MAX_UPLOAD_SIZE:
            return error_response(
                request,
                status_code=413,
                code="upload_batch_too_large",
                message="The combined file size exceeds the batch limit.",
            )

        try:
            content = content_bytes.decode("utf-8")
        except UnicodeDecodeError:
            return error_response(
                request,
                status_code=422,
                code="upload_file_invalid_utf8",
                message="Text files must be valid UTF-8.",
            )
        documents.append(
            Document(project_id=project.id, content=content, status="pending")
        )

    db.add_all(documents)
    await db.commit()
    return {"message": f"Successfully uploaded {len(documents)} documents"}


if __name__ == "__main__":
    uvicorn.run(app, host="0.0.0.0", port=8000)
