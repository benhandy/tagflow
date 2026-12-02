from collections.abc import Mapping

from fastapi import Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from slowapi.errors import RateLimitExceeded
from starlette.exceptions import HTTPException as StarletteHTTPException


def error_response(
    request: Request,
    *,
    status_code: int,
    code: str,
    message: str,
    details: list[dict[str, str]] | None = None,
    headers: Mapping[str, str] | None = None,
) -> JSONResponse:
    return JSONResponse(
        status_code=status_code,
        headers=dict(headers) if headers else None,
        content={
            "error": {
                "code": code,
                "message": message,
                "request_id": getattr(request.state, "request_id", "unknown"),
                "details": details or [],
            }
        },
    )


async def handle_http_exception(
    request: Request, error: StarletteHTTPException
) -> JSONResponse:
    status_code = error.status_code
    if status_code >= 500:
        code = "service_unavailable" if status_code == 503 else "internal_error"
        message = (
            "Service unavailable" if status_code == 503 else "Internal server error"
        )
    else:
        code = {
            400: "bad_request",
            401: "unauthorized",
            403: "forbidden",
            404: "not_found",
            405: "method_not_allowed",
            409: "conflict",
            422: "validation_error",
            429: "rate_limited",
        }.get(status_code, "http_error")
        message = error.detail if isinstance(error.detail, str) else "Request failed"

    return error_response(
        request,
        status_code=status_code,
        code=code,
        message=message,
        headers=error.headers,
    )


async def handle_validation_exception(
    request: Request, error: RequestValidationError
) -> JSONResponse:
    details: list[dict[str, str]] = []
    for item in error.errors():
        location = ".".join(str(part) for part in item.get("loc", ()))
        details.append(
            {
                "field": location,
                "message": str(item.get("msg", "Invalid value")),
                "type": str(item.get("type", "invalid")),
            }
        )
    return error_response(
        request,
        status_code=422,
        code="validation_error",
        message="Request validation failed",
        details=details,
    )


async def handle_rate_limit_exception(
    request: Request, _error: RateLimitExceeded
) -> JSONResponse:
    return error_response(
        request,
        status_code=429,
        code="rate_limited",
        message="Too many AI requests. Try again later.",
    )
