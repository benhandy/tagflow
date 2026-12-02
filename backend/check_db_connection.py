"""Manual database connectivity check; this is not a pytest test suite."""

import os
import sys
from pathlib import Path

from sqlalchemy import create_engine, text
from sqlalchemy.engine import URL
from dotenv import load_dotenv

load_dotenv(Path(__file__).with_name(".env"))


def check_database_connection() -> bool:
    required = ("POSTGRES_USER", "POSTGRES_PASSWORD", "POSTGRES_DB")
    missing = [name for name in required if not os.getenv(name)]
    if missing:
        print("Database settings are missing: " + ", ".join(missing))
        return False

    url = URL.create(
        "postgresql+psycopg2",
        username=os.environ["POSTGRES_USER"],
        password=os.environ["POSTGRES_PASSWORD"],
        host=os.getenv("POSTGRES_SERVER", "localhost"),
        port=int(os.getenv("POSTGRES_PORT", "5432")),
        database=os.environ["POSTGRES_DB"],
    )
    target = f"{url.host}:{url.port}/{url.database}"
    print(f"Checking database connection to {target}")

    try:
        with create_engine(url).connect() as connection:
            value = connection.execute(text("SELECT 1")).scalar_one()
        print(f"Database connection succeeded (SELECT 1 returned {value})")
        return True
    except Exception as error:
        print(f"Database connection failed ({type(error).__name__})")
        return False


if __name__ == "__main__":
    sys.exit(0 if check_database_connection() else 1)
