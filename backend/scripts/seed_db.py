"""Create or refresh synthetic local users and annotation data."""

import asyncio
import os
from pathlib import Path

from dotenv import load_dotenv
from sqlalchemy import select

from core.security import get_password_hash
from database import AsyncSessionLocal
from models import Document, Project, User, UserRole

SAMPLE_CONTENT = "Avery Lane works at Northstar Research in Providence, Rhode Island."


async def seed_database() -> None:
    admin_password = os.getenv("TAGFLOW_SEED_ADMIN_PASSWORD")
    annotator_password = os.getenv("TAGFLOW_SEED_ANNOTATOR_PASSWORD")
    if not admin_password or not annotator_password:
        raise RuntimeError(
            "Set TAGFLOW_SEED_ADMIN_PASSWORD and "
            "TAGFLOW_SEED_ANNOTATOR_PASSWORD before seeding."
        )

    async with AsyncSessionLocal() as session:
        admin = await session.scalar(
            select(User).where(User.email == "admin@tagflow.ai")
        )
        if admin is None:
            admin = User(
                email="admin@tagflow.ai",
                name="Demo Admin",
                role=UserRole.ADMIN,
                hashed_password="",
            )
            session.add(admin)
        admin.hashed_password = get_password_hash(admin_password)
        admin.role = UserRole.ADMIN

        annotator = await session.scalar(
            select(User).where(User.email == "annotator@tagflow.ai")
        )
        if annotator is None:
            annotator = User(
                email="annotator@tagflow.ai",
                name="Demo Annotator",
                role=UserRole.ANNOTATOR,
                hashed_password="",
            )
            session.add(annotator)
        annotator.hashed_password = get_password_hash(annotator_password)
        annotator.role = UserRole.ANNOTATOR

        await session.flush()

        project = await session.scalar(
            select(Project).where(Project.name == "Sample Project")
        )
        if project is None:
            project = Project(
                name="Sample Project",
                description="Synthetic data for trying Tagflow locally.",
                schema={
                    "type": "entity_recognition",
                    "labels": ["PERSON", "ORGANIZATION", "LOCATION"],
                },
                created_by=admin.id,
            )
            session.add(project)
            await session.flush()

        document = await session.scalar(
            select(Document).where(
                Document.project_id == project.id,
                Document.content == SAMPLE_CONTENT,
            )
        )
        if document is None:
            session.add(
                Document(
                    project_id=project.id,
                    content=SAMPLE_CONTENT,
                    status="pending",
                )
            )

        await session.commit()
    print("Synthetic users, project, and document are ready.")


def main() -> None:
    load_dotenv(Path(__file__).resolve().parents[1] / ".env")
    asyncio.run(seed_database())


if __name__ == "__main__":
    main()
