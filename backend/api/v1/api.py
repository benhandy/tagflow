from fastapi import APIRouter
from .endpoints import annotations, health
from routers import annotations as batch_annotations

api_router = APIRouter()
api_router.include_router(annotations.router)
api_router.include_router(health.router)
api_router.include_router(batch_annotations.router)
