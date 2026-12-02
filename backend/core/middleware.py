from fastapi import Request, status
from fastapi.responses import JSONResponse
from core.logging import logger, APIException
from core.errors import error_response
from typing import Callable
from time import monotonic
from uuid import uuid4


async def error_handler(request: Request, call_next: Callable) -> JSONResponse:
    request_id = uuid4().hex
    request.state.request_id = request_id
    started = monotonic()

    with logger.contextualize(request_id=request_id):
        try:
            response = await call_next(request)
        except APIException as error:
            is_safe_message = error.internal_code == "ai_not_configured"
            response = error_response(
                request,
                status_code=error.status_code,
                code=error.internal_code or "api_error",
                message=(
                    error.detail
                    if error.status_code < 500 or is_safe_message
                    else "Internal server error"
                ),
            )
        except Exception:
            logger.exception("Unhandled request exception")
            response = error_response(
                request,
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                code="internal_error",
                message="Internal server error",
            )

        response.headers["X-Request-ID"] = request_id
        logger.bind(
            event="http.request.completed",
            method=request.method,
            path=request.url.path,
            status_code=response.status_code,
            duration_ms=round((monotonic() - started) * 1000, 2),
        ).info("HTTP request completed")
        return response
