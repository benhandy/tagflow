"""Lazy OpenAI client creation so manual annotation works without an API key."""

from openai import AsyncOpenAI

from core.config import settings

_client: AsyncOpenAI | None = None


class AIConfigurationError(RuntimeError):
    """Raised when an AI endpoint is used without an API key."""


def get_openai_client() -> AsyncOpenAI:
    global _client

    key = settings.OPENAI_API_KEY
    value = key.get_secret_value().strip() if key else ""
    if not value or value.lower().startswith(("your-", "replace-", "placeholder")):
        raise AIConfigurationError(
            "AI annotation is unavailable until OPENAI_API_KEY is configured."
        )

    if _client is None:
        _client = AsyncOpenAI(api_key=value)
    return _client


async def close_openai_client() -> None:
    global _client
    if _client is not None:
        await _client.close()
        _client = None
