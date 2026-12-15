import json
from types import SimpleNamespace
from unittest.mock import AsyncMock

import pytest

from services.ai_annotation_service import AIAnnotationError, AIAnnotationService


SOURCE = "😀 Avery and Avery"
FIRST = {"text": "Avery", "label": "PERSON", "start": 3, "end": 8, "confidence": 0.9}
SECOND = {**FIRST, "start": 13, "end": 18}


def mock_service(content):
    response = SimpleNamespace(
        choices=[SimpleNamespace(message=SimpleNamespace(content=content))]
    )
    create = AsyncMock(return_value=response)
    client = SimpleNamespace(
        chat=SimpleNamespace(completions=SimpleNamespace(create=create))
    )
    return AIAnnotationService(client=client), create


@pytest.mark.asyncio
async def test_entity_suggestions_keep_each_occurrence_once() -> None:
    source = SimpleNamespace(content=SOURCE)
    project = SimpleNamespace(
        schema={"type": "entity_recognition", "labels": ["PERSON"]}
    )
    service, create = mock_service(
        json.dumps({"entities": [FIRST, FIRST, SECOND], "confidence": "0.93"})
    )

    result = await service.annotate_document(source, project, db=None)

    assert result["entities"] == [FIRST, SECOND]
    assert result["confidence"] == 0.93
    messages = create.await_args.kwargs["messages"]
    assert "UTF-16" in messages[0]["content"]
    assert messages[1]["content"] == SOURCE


@pytest.mark.parametrize(
    "entity",
    [
        {**FIRST, "start": 2, "end": 7},
        {**FIRST, "end": 50},
        {**FIRST, "label": "LOCATION"},
        {**FIRST, "confidence": 1.5},
        {**FIRST, "confidence": "Infinity"},
    ],
)
@pytest.mark.asyncio
async def test_invalid_entity_rejects_the_result(entity) -> None:
    source = SimpleNamespace(content=SOURCE)
    project = SimpleNamespace(schema={"type": "ner", "labels": ["PERSON"]})
    service, create = mock_service(json.dumps({"entities": [SECOND, entity]}))

    with pytest.raises(AIAnnotationError, match="does not match the source or labels"):
        await service.annotate_document(source, project, db=None)

    create.assert_awaited_once()


@pytest.mark.parametrize(
    "content",
    [
        "[]",
        '{"entities": {}}',
        '{"label": "positive", "confidence": 1e999}',
        '{"label": null, "confidence": 0.95}',
        '{"label": "unknown", "confidence": 0.95}',
    ],
)
@pytest.mark.asyncio
async def test_invalid_response_shape_or_number_is_a_suggestion_failure(
    content,
) -> None:
    service, create = mock_service(content)
    source = SimpleNamespace(content="Synthetic source")
    project = SimpleNamespace(schema={"labels": ["positive"]})

    with pytest.raises(AIAnnotationError):
        await service.annotate_document(source, project, db=None)

    create.assert_awaited_once()


@pytest.mark.asyncio
async def test_valid_entities_cannot_carry_invalid_batch_confidence() -> None:
    service, _ = mock_service(
        json.dumps({"entities": [FIRST], "confidence": {"score": 0.95}})
    )
    source = SimpleNamespace(content=SOURCE)
    project = SimpleNamespace(schema={"labels": ["PERSON"]})

    with pytest.raises(AIAnnotationError, match="Invalid confidence from AI"):
        await service.annotate_document(source, project, db=None)


@pytest.mark.asyncio
async def test_configured_classification_remains_a_suggestion() -> None:
    service, _ = mock_service('{"label": "positive", "confidence": "0.95"}')
    source = SimpleNamespace(content="Synthetic source")
    project = SimpleNamespace(schema={"labels": ["positive"]})

    assert await service.annotate_document(source, project, db=None) == {
        "label": "positive",
        "confidence": 0.95,
    }


@pytest.mark.parametrize(
    ("starting_temperature", "attempt_temperatures"),
    [(0.3, [0.3, 0.2, 0.1]), (0.05, [0.05, 0.0, 0.0])],
)
@pytest.mark.asyncio
async def test_low_confidence_retries_reset_temperature_per_document(
    starting_temperature, attempt_temperatures
) -> None:
    service, create = mock_service('{"label": "positive", "confidence": 0.5}')
    service.temperature = starting_temperature
    project = SimpleNamespace(schema={"labels": ["positive"]})

    for text in ("First document", "Second document"):
        result = await service.annotate_document(
            SimpleNamespace(content=text), project, db=None
        )
        assert result["needs_review"] is True

    temperatures = [call.kwargs["temperature"] for call in create.await_args_list]
    assert temperatures == pytest.approx(attempt_temperatures * 2)
