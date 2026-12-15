from pydantic import BaseModel, Field, ValidationError


class SourceSpan(BaseModel):
    text: str
    label: str
    start: int = Field(strict=True, ge=0)
    end: int = Field(strict=True, gt=0)
    confidence: float = Field(ge=0, le=1)


def read_source_span(value: object, source_utf16: bytes) -> SourceSpan | None:
    """Validate a half-open span against browser-compatible UTF-16 offsets."""
    try:
        span = SourceSpan.model_validate(value)
        excerpt_utf16 = span.text.encode("utf-16-le")
    except (ValidationError, UnicodeEncodeError):
        return None
    if span.end <= span.start or 2 * span.end > len(source_utf16):
        return None
    if source_utf16[2 * span.start : 2 * span.end] != excerpt_utf16:
        return None
    return span
