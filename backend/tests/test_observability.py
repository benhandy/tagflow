import json
import sys
from io import StringIO
from uuid import UUID

from fastapi.testclient import TestClient

from core.logging import logger, setup_logging
from main import app


def test_response_request_id_matches_structured_stdout_log(
    monkeypatch, tmp_path
) -> None:
    monkeypatch.chdir(tmp_path)
    output = StringIO()
    original_stdout = sys.stdout
    monkeypatch.setattr(sys, "stdout", output)
    setup_logging()

    try:
        with TestClient(app) as client:
            response = client.get(
                "/health/live", headers={"X-Request-ID": "caller-controlled"}
            )

        request_id = response.headers["X-Request-ID"]
        assert UUID(request_id).hex == request_id
        assert request_id != "caller-controlled"

        records = [json.loads(line) for line in output.getvalue().splitlines()]
        request_log = next(
            record
            for record in records
            if record["record"]["extra"].get("event") == "http.request.completed"
        )
        assert request_log["record"]["extra"]["request_id"] == request_id
        assert request_log["record"]["extra"]["path"] == "/health/live"
        assert request_log["record"]["extra"]["status_code"] == 200
        assert not (tmp_path / "logs").exists()
    finally:
        logger.remove()
        monkeypatch.setattr(sys, "stdout", original_stdout)
        setup_logging()
