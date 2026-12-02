import os


os.environ.setdefault("POSTGRES_SERVER", "127.0.0.1")
os.environ.setdefault("POSTGRES_PORT", "5432")
os.environ.setdefault("POSTGRES_USER", "tagflow_test")
os.environ.setdefault("POSTGRES_PASSWORD", "test-only-database-password")
os.environ.setdefault("POSTGRES_DB", "tagflow_test")
os.environ["SECRET_KEY"] = "test-only-signing-key-with-32-characters"
os.environ["OPENAI_API_KEY"] = ""
