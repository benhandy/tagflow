from typing import Dict, Any
from openai import AsyncOpenAI, AuthenticationError
from models import Document, Project, Annotation
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
import json
import math
from enum import Enum
import numpy as np
from .prompt_templates import PromptManager, AnnotationType
from core.spans import read_source_span
from services.openai_client import AIConfigurationError, get_openai_client


class AnnotationConfidence(Enum):
    LOW = 0.6
    MEDIUM = 0.8
    HIGH = 0.9


def _finite_json_number(value: str) -> float:
    number = float(value)
    if not math.isfinite(number):
        raise ValueError("AI response contains a non-finite number")
    return number


class AIAnnotationService:
    def __init__(self, model: str = "gpt-3.5-turbo", client: AsyncOpenAI | None = None):
        self.model = model
        self.client = client
        self.confidence_threshold = AnnotationConfidence.MEDIUM.value
        self.temperature = 0.3
        self.max_retries = 2
        self.prompt_manager = PromptManager()

    async def generate_system_prompt(self, project_schema: Dict) -> str:
        """Generate a context-aware system prompt using the prompt manager"""
        schema_type = project_schema.get("type", "classification")
        labels = project_schema.get("labels", [])
        domain = project_schema.get("domain")
        examples = project_schema.get("examples", [])

        # Map schema type to AnnotationType
        task_type = {
            "classification": AnnotationType.CLASSIFICATION,
            "ner": AnnotationType.ENTITY_RECOGNITION,
            "entity_recognition": AnnotationType.ENTITY_RECOGNITION,
            "sentiment": AnnotationType.SENTIMENT,
            "relation": AnnotationType.RELATION,
        }.get(schema_type, AnnotationType.CLASSIFICATION)

        return self.prompt_manager.get_prompt(
            task_type=task_type, labels=labels, domain=domain, examples=examples
        )

    async def annotate_document(
        self,
        document: Document,
        project: Project,
        db: AsyncSession,
        retry_count: int = 0,
        *,
        temperature: float | None = None,
    ) -> Dict[str, Any]:
        """Annotate a single document with retry logic and confidence thresholding"""
        if temperature is None:
            temperature = self.temperature
        try:
            system_prompt = await self.generate_system_prompt(project.schema)

            client = self.client or get_openai_client()
            response = await client.chat.completions.create(
                model=self.model,
                messages=[
                    {"role": "system", "content": system_prompt},
                    {"role": "user", "content": document.content},
                ],
                temperature=temperature,
                max_tokens=1000,
            )

            result = self._parse_ai_response(
                response.choices[0].message.content or "{}",
                source=document.content,
                project_schema=project.schema,
            )

            # Apply confidence thresholding
            if self._check_confidence_threshold(result):
                # Store the successful prompt for future reference
                await self._store_successful_prompt(db, system_prompt, document, result)
                return result
            elif retry_count < self.max_retries:
                return await self.annotate_document(
                    document,
                    project,
                    db,
                    retry_count + 1,
                    temperature=max(0.0, temperature - 0.1),
                )
            else:
                return self._create_low_confidence_result()

        except AIConfigurationError as error:
            raise AIAnnotationError(str(error)) from error
        except AuthenticationError:
            raise
        except AIAnnotationError:
            raise
        except Exception as e:
            if retry_count < self.max_retries:
                return await self.annotate_document(
                    document, project, db, retry_count + 1, temperature=temperature
                )
            raise AIAnnotationError(
                f"Failed to annotate document after {self.max_retries} retries: {str(e)}"
            )

    def _parse_ai_response(
        self, content: str, *, source: str, project_schema: dict
    ) -> dict[str, Any]:
        """Check that suggestions are safe to store and that entity spans match the source."""
        try:
            result = json.loads(
                content,
                parse_float=_finite_json_number,
                parse_constant=_finite_json_number,
            )
        except ValueError:
            raise AIAnnotationError("Invalid JSON response from AI") from None
        if not isinstance(result, dict):
            raise AIAnnotationError("AI response must be a JSON object")

        if "label" in result or "confidence" in result:
            try:
                confidence = float(result["confidence"])
            except (KeyError, TypeError, ValueError, OverflowError):
                raise AIAnnotationError("Invalid confidence from AI") from None
            if not 0 <= confidence <= 1:
                raise AIAnnotationError("Invalid confidence from AI")
            result["confidence"] = confidence

        expected_labels = project_schema.get("labels", [])
        if "entities" not in result:
            if "label" in result:
                label = result["label"]
                if (
                    not isinstance(label, str)
                    or not label.strip()
                    or (expected_labels and label not in expected_labels)
                ):
                    raise AIAnnotationError(
                        "An AI label does not match the project labels"
                    )
            return result

        if not isinstance(result["entities"], list) or "label" in result:
            raise AIAnnotationError("Invalid entity suggestions from AI")

        source_utf16 = source.encode("utf-16-le")
        entities = []
        seen = set()
        for entity in result["entities"]:
            span = read_source_span(entity, source_utf16)
            if (
                span is None
                or not span.label.strip()
                or (expected_labels and span.label not in expected_labels)
            ):
                raise AIAnnotationError(
                    "An AI entity does not match the source or labels"
                )
            key = (span.start, span.end, span.label)
            if key not in seen:
                seen.add(key)
                entities.append({**entity, "confidence": span.confidence})
        result["entities"] = entities
        return result

    def _check_confidence_threshold(self, result: Dict[str, Any]) -> bool:
        """Check if annotation meets confidence threshold"""
        if "label" in result:
            return result["confidence"] >= self.confidence_threshold
        elif "entities" in result:
            return all(
                entity["confidence"] >= self.confidence_threshold
                for entity in result["entities"]
            )
        return False

    async def _store_successful_prompt(
        self, db: AsyncSession, prompt: str, document: Document, result: Dict[str, Any]
    ) -> None:
        """Store successful prompts for active learning"""
        # Implementation depends on your prompt storage model
        pass

    def _create_low_confidence_result(self) -> Dict[str, Any]:
        """Create a result indicating low confidence"""
        return {"label": "uncertain", "confidence": 0.0, "needs_review": True}

    async def learn_from_corrections(
        self, db: AsyncSession, document_id: str, corrections: Dict[str, Any]
    ) -> None:
        """Update AI model based on human corrections"""
        # Fetch original annotation and document
        result = await db.execute(
            select(Annotation, Document)
            .join(Document)
            .where(Document.id == document_id)
        )
        annotation, document = result.one()

        # Store correction as training example
        await self._store_training_example(
            db, document.content, annotation.content, corrections
        )

        # Adjust confidence thresholds based on historical accuracy
        await self._update_confidence_thresholds(db)

    async def _store_training_example(
        self, db: AsyncSession, text: str, ai_annotation: Dict, human_correction: Dict
    ) -> None:
        """Store examples for active learning"""
        # Implementation depends on your training example storage model
        pass

    async def _update_confidence_thresholds(self, db: AsyncSession) -> None:
        """Dynamically adjust confidence thresholds based on performance"""
        # Fetch recent annotation history
        recent_annotations = await db.execute(
            select(Annotation)
            .where(Annotation.verified.is_(True))
            .order_by(Annotation.created_at.desc())
            .limit(1000)
        )

        # Calculate accuracy at different confidence levels
        confidences = []
        accuracies = []
        for ann in recent_annotations.scalars():
            if "confidence" in ann.content:
                confidences.append(ann.content["confidence"])
                accuracies.append(1.0 if ann.verified else 0.0)

        if confidences:
            # Update threshold based on historical performance
            confidence_matrix = np.array(list(zip(confidences, accuracies)))
            optimal_threshold = self._find_optimal_threshold(confidence_matrix)
            self.confidence_threshold = optimal_threshold

    def _find_optimal_threshold(self, confidence_matrix: np.ndarray) -> float:
        """Find optimal confidence threshold using F1 score"""
        thresholds = np.arange(0.5, 1.0, 0.05)
        best_f1 = 0
        best_threshold = 0.8  # Default

        for threshold in thresholds:
            predictions = confidence_matrix[:, 0] >= threshold
            true_labels = confidence_matrix[:, 1] > 0.5

            tp = np.sum((predictions == 1) & (true_labels == 1))
            fp = np.sum((predictions == 1) & (true_labels == 0))
            fn = np.sum((predictions == 0) & (true_labels == 1))

            precision = tp / (tp + fp) if (tp + fp) > 0 else 0
            recall = tp / (tp + fn) if (tp + fn) > 0 else 0
            f1 = (
                2 * (precision * recall) / (precision + recall)
                if (precision + recall) > 0
                else 0
            )

            if f1 > best_f1:
                best_f1 = f1
                best_threshold = threshold

        return best_threshold


class AIAnnotationError(Exception):
    pass
