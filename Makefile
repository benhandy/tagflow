.PHONY: help setup env backend-install frontend-install up down logs seed api-dev web-dev check backend-check frontend-check typecheck test-db route-map-check verify-compose

help:
	@printf '%s\n' \
	  'setup             Copy the env template and install locked dependencies' \
	  'env               Create backend/.env without overwriting an existing file' \
	  'up / down / logs  Start, stop, or follow the Compose stack' \
	  'seed              Add synthetic demo users and sample data' \
	  'api-dev / web-dev Run the backend or frontend in development mode' \
	  'typecheck        Run the frontend TypeScript check' \
	  'test-db           Create the local isolated integration-test database' \
	  'check             Run frontend and backend checks' \
	  'verify-compose    Validate Compose config and build images'

setup: env backend-install frontend-install

env:
	@if [ -e backend/.env ]; then \
	  echo 'Keeping existing backend/.env'; \
	else \
	  umask 077 && cp backend/.env.example backend/.env && \
	  echo 'Created backend/.env from backend/.env.example; edit its local values before starting Tagflow.'; \
	fi

backend-install:
	python3.13 -m venv backend/.venv
	backend/.venv/bin/python -m pip install --require-hashes -r backend/requirements-dev.lock

frontend-install:
	cd front && npm ci

up:
	docker compose --env-file backend/.env up --build -d

down:
	docker compose --env-file backend/.env down

logs:
	docker compose --env-file backend/.env logs --follow

seed:
	docker compose --env-file backend/.env exec backend python -m scripts.seed_db

api-dev:
	cd backend && .venv/bin/alembic upgrade head
	cd backend && .venv/bin/uvicorn main:app --reload --port 8000

web-dev:
	cd front && npm run dev

check: frontend-check backend-check

frontend-check:
	cd front && npm run lint
	cd front && npm run format:check
	cd front && npm test
	cd front && npm run build
	cd front && npm audit --audit-level=high

typecheck:
	cd front && npm run typecheck

test-db:
	backend/scripts/setup_test_db.sh

backend-check: route-map-check
	cd backend && .venv/bin/ruff check .
	cd backend && .venv/bin/ruff format --check .
	cd backend && .venv/bin/mypy --config-file mypy.ini
	cd backend && .venv/bin/pytest --cov=main --cov=api --cov=core --cov=services --cov=models --cov=database --cov-report=term-missing --cov-report=json:coverage.json
	cd backend && .venv/bin/python scripts/check_coverage.py

route-map-check:
	cd backend && .venv/bin/python -m scripts.check_api_route_map

verify-compose:
	docker compose --env-file backend/.env config --quiet
	docker compose --env-file backend/.env build
