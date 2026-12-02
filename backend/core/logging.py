import sys
from loguru import logger
from core.config import settings


# Configure loguru logger
def setup_logging() -> None:
    logger.remove()
    logger.add(
        sys.stdout,
        serialize=True,
        level=settings.LOG_LEVEL,
        backtrace=False,
        diagnose=False,
    )


# Custom exception handler
class APIException(Exception):
    def __init__(
        self, status_code: int, detail: str, internal_code: str | None = None
    ) -> None:
        self.status_code = status_code
        self.detail = detail
        self.internal_code = internal_code
        logger.bind(
            event="api.exception",
            status_code=status_code,
            internal_code=internal_code,
        ).error("API exception")
