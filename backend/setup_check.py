"""Check local configuration and migration files without contacting services."""

from pathlib import Path


def check_files() -> bool:
    required = (
        Path(".env"),
        Path("main.py"),
        Path("models/__init__.py"),
        Path("database.py"),
        Path("alembic.ini"),
        Path("requirements.lock"),
        Path("migrations/versions"),
    )
    missing = [str(path) for path in required if not path.exists()]
    if missing:
        print("Missing setup files: " + ", ".join(missing))
        return False
    print("Required project files are present.")
    return True


def check_settings() -> bool:
    try:
        from core.config import settings

        _ = settings.SQLALCHEMY_DATABASE_URI
    except Exception as error:
        print(
            f"Settings did not load ({type(error).__name__}). "
            "Check backend/.env against backend/.env.example."
        )
        return False
    print("Required settings are valid.")
    return True


def check_models() -> bool:
    try:
        from models import Base

        tables = set(Base.metadata.tables)
    except Exception as error:
        print(f"Models did not load ({type(error).__name__}).")
        return False
    expected = {"users", "projects", "documents", "annotations"}
    missing = sorted(expected - tables)
    if missing:
        print("Models are missing tables: " + ", ".join(missing))
        return False
    print("Database models are available.")
    return True


def main() -> None:
    checks = (check_files(), check_settings(), check_models())
    if not all(checks):
        raise SystemExit(1)
    print("Setup looks ready. Apply schema with: alembic upgrade head")


if __name__ == "__main__":
    main()
