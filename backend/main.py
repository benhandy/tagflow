from contextlib import asynccontextmanager
from datetime import UTC, datetime

from fastapi import FastAPI, HTTPException, Depends, Body, UploadFile, File, Request
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy.ext.asyncio import AsyncSession
from pydantic import BaseModel
from database import get_db
from models import User, Project, Document, Annotation
from sqlalchemy import delete, select
from uuid import UUID
import uvicorn
from typing import List
from api.v1.api import api_router
from core.config import settings
from core.logging import setup_logging, logger
from core.middleware import error_handler
from services.ai_annotation_service import AIAnnotationService, AIAnnotationError
from core.deps import get_current_user
from services.openai_client import (
    AIConfigurationError,
    close_openai_client,
    get_openai_client,
)

# setup logging
setup_logging()


@asynccontextmanager
async def lifespan(_: FastAPI):
    logger.info("Starting up TagFlow API")
    yield
    await close_openai_client()
    logger.info("Shutting down TagFlow API")


app = FastAPI(title=settings.PROJECT_NAME, version=settings.VERSION, lifespan=lifespan)

# add CORS middleware
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.BACKEND_CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# add error handling middleware
@app.middleware("http")
async def middleware(request: Request, call_next):
    return await error_handler(request, call_next)


app.include_router(api_router, prefix=settings.API_V1_STR)


class DocumentRequest(BaseModel):
    text: str
    project_id: str


@app.get("/")
async def root():
    logger.info("Root endpoint accessed")
    return {"status": "online", "app": "TagFlow", "time": datetime.now(UTC).isoformat()}


@app.post("/api/annotate")
async def annotate_text(
    request: DocumentRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    try:
        # verify project exists
        project = await db.execute(
            select(Project).where(Project.id == request.project_id)
        )
        project = project.scalar_one_or_none()
        if not project:
            raise HTTPException(status_code=404, detail="Project not found")

        # create document
        document = Document(project_id=request.project_id, content=request.text)
        db.add(document)
        await db.flush()

        # get annotations from openai
        response = await get_openai_client().chat.completions.create(
            model=settings.OPENAI_MODEL,
            messages=[
                {
                    "role": "system",
                    "content": "You are a helpful assistant that analyzes text and provides annotations.",
                },
                {
                    "role": "user",
                    "content": f"Please analyze this text and provide key annotations: {request.text}",
                },
            ],
        )

        annotations = (response.choices[0].message.content or "").split("\n")

        # store annotation in db
        annotation = Annotation(
            document_id=document.id,
            content=annotations,
            model_version=settings.OPENAI_MODEL,
        )
        db.add(annotation)
        await db.flush()

        return {"annotations": annotations}
    except AIConfigurationError as error:
        raise HTTPException(status_code=503, detail=str(error)) from error
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@app.post("/api/projects")
async def create_project(
    project_data: dict = Body(...),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    try:
        # create default schema if none provided
        default_schema = {
            "type": "text_classification",
            "labels": ["positive", "negative", "neutral"],
            "multi_label": False,
        }

        new_project = Project(
            name=project_data["name"],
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
        print(f"Project creation error: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))


@app.get("/api/projects")
async def get_projects(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    try:
        result = await db.execute(select(Project))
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
    try:
        project_key = UUID(project_id)
    except ValueError:
        raise HTTPException(status_code=404, detail="Project not found")
    project = await db.get(Project, project_key)
    if not project:
        raise HTTPException(status_code=404, detail="Project not found")
    return {
        "id": str(project.id),
        "name": project.name,
        "description": project.description,
        "schema": project.schema or {},
    }


@app.get("/api/projects/{project_id}/documents")
async def get_project_documents(
    project_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(select(Document).where(Document.project_id == project_id))
    documents = result.scalars().all()
    document_ids = [doc.id for doc in documents]
    annotated_ids = set()
    if document_ids:
        annotation_result = await db.execute(
            select(Annotation.document_id).where(
                Annotation.document_id.in_(document_ids)
            )
        )
        annotated_ids = set(annotation_result.scalars().all())
    return [
        {
            "id": str(doc.id),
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
    document = await db.get(Document, document_id)
    if not document:
        raise HTTPException(status_code=404, detail="Document not found")
    return {
        "id": str(document.id),
        "project_id": str(document.project_id),
        "content": document.content,
    }


@app.get("/api/documents/{document_id}/annotations")
async def get_document_annotations(
    document_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(
        select(Annotation).where(Annotation.document_id == document_id)
    )
    annotations = result.scalars().all()
    return [{"id": ann.id, "content": ann.content} for ann in annotations]


@app.put("/api/documents/{document_id}/annotations")
async def save_document_annotations(
    document_id: str,
    annotations: List[dict] = Body(...),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    document = await db.get(Document, document_id)
    if not document:
        raise HTTPException(status_code=404, detail="Document not found")

    await db.execute(
        delete(Annotation).where(
            Annotation.document_id == document_id,
            Annotation.model_version == "manual",
        )
    )
    if annotations:
        db.add(
            Annotation(
                document_id=document_id,
                content=annotations,
                model_version="manual",
                confidence_score=1.0,
            )
        )
    await db.commit()
    return {"annotations": annotations}


@app.post("/api/annotations/batch/{project_id}")
async def batch_annotate_documents(
    project_id: str,
    document_ids: List[str] = Body(...),
    model: str = "gpt-3.5-turbo",
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    if model not in {"gpt-3.5-turbo", "gpt-4"}:
        raise HTTPException(status_code=400, detail="Unsupported annotation model")

    try:
        project_key = UUID(project_id)
    except ValueError:
        raise HTTPException(status_code=404, detail="Project not found")
    project = await db.get(Project, project_key)
    if not project:
        raise HTTPException(status_code=404, detail="Project not found")

    if not document_ids:
        raise HTTPException(status_code=400, detail="Select at least one document")

    try:
        get_openai_client()
    except AIConfigurationError as error:
        raise HTTPException(status_code=503, detail=str(error)) from error

    result = await db.execute(
        select(Document).where(
            Document.project_id == project_id,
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
    result = await db.execute(select(Document).where(Document.id == document_id))
    document = result.scalar_one_or_none()
    if not document:
        raise HTTPException(status_code=404, detail="Document not found")

    document.content = content
    await db.commit()
    return {"message": "Document updated successfully"}


@app.get("/api/projects/{project_id}/stats")
async def get_project_stats(
    project_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    # add project statistics logic
    pass


@app.get("/test")
async def test():
    return {
        "status": "ok",
        "message": "TagFlow API is working!",
        "timestamp": datetime.now(UTC).isoformat(),
    }


@app.post("/api/projects/{project_id}/documents/batch")
async def upload_documents(
    project_id: str,
    files: List[UploadFile] = File(...),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    try:
        uploaded_docs = []
        for file in files:
            content = await file.read()
            doc = Document(
                project_id=project_id, content=content.decode(), status="pending"
            )
            db.add(doc)
            uploaded_docs.append(doc)

        await db.commit()
        return {"message": f"Successfully uploaded {len(uploaded_docs)} documents"}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@app.post("/api/documents/{document_id}/annotate")
async def annotate_document_with_ai(
    document_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    try:
        # get document
        doc = await db.get(Document, document_id)
        if not doc:
            raise HTTPException(status_code=404, detail="Document not found")

        # get project schema
        project = await db.get(Project, doc.project_id)

        # generate AI annotation
        response = await get_openai_client().chat.completions.create(
            model=settings.OPENAI_MODEL,
            messages=[
                {
                    "role": "system",
                    "content": f"You are an expert at {project.schema['type']} annotation. Available labels: {project.schema['labels']}",
                },
                {
                    "role": "user",
                    "content": f"Please analyze this text and provide labels: {doc.content}",
                },
            ],
            temperature=0.3,
        )

        # calculate confidence score (example)
        confidence_score = 0.85  # maybe implement more sophisticated scoring later

        # create annotation
        annotation = Annotation(
            document_id=document_id,
            content=response.choices[0].message.content or "",
            confidence_score=confidence_score,
            verified=False,
        )

        db.add(annotation)
        await db.commit()

        return {"annotation": annotation.content, "confidence_score": confidence_score}
    except AIConfigurationError as error:
        raise HTTPException(status_code=503, detail=str(error)) from error
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


if __name__ == "__main__":
    uvicorn.run(app, host="0.0.0.0", port=8000)
