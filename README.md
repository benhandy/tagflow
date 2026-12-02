# Tagflow

Tagflow is a text annotation app for preparing machine-learning datasets. Select spans of text, assign labels, and save annotations. Batch annotation can request AI suggestions across selected documents.

![Tagflow sign-in screen](docs/tagflow-login.png)

The app runs locally with synthetic sample data. There is no public demo account.

## What it does

- Sign in and browse projects and documents.
- Select text spans and assign labels from a project schema.
- Save manual annotations without an AI key.
- Request AI annotations with an OpenAI API key.

Project creation and document uploads are available through the API. The UI focuses on reviewing and annotating existing text projects.

## How it fits together

```mermaid
flowchart LR
  A[React + TypeScript UI] -->|authenticated API requests| B[FastAPI]
  B --> C[(PostgreSQL)]
  B -->|optional AI suggestions| D[OpenAI API]
```

- React 18, TypeScript, Vite, React Router, and Axios power the frontend.
- FastAPI and SQLAlchemy provide the API and database layer.
- Alembic creates and updates the database schema.
- Dependencies are pinned in the npm lockfile and hashed Python lockfiles.
- The API writes JSON logs to stdout and includes a server-generated `X-Request-ID` response header.

## Requirements

- Python 3.13
- Node.js 24
- PostgreSQL 16, or Docker Compose
- OpenAI API key only for AI suggestions

## Run with Docker Compose

Copy `backend/.env.example` to `backend/.env`. Set a database password and generate a stable signing key:

```bash
python -c 'import secrets; print(secrets.token_urlsafe(32))'
```

Put the generated value in `SECRET_KEY`. Set unique `TAGFLOW_SEED_ADMIN_PASSWORD` and `TAGFLOW_SEED_ANNOTATOR_PASSWORD` values in the same file. Leave `OPENAI_API_KEY` empty to try manual annotation without AI.

The backend validates required settings before startup. Errors identify missing or invalid variable names without printing their values. Redis host and port are optional and default to localhost.

The batch AI endpoint accepts 1–20 document UUIDs and is limited to 10 requests per minute per client IP by default (`AI_REQUESTS_PER_MINUTE`). The limiter is in memory for this single-process app; multi-worker deployments need shared rate-limit storage. Behind a reverse proxy, configure trusted client IP handling before relying on per-IP limits.

Start the database and app. Compose reads credentials from that one backend env file; the backend container connects to the database service by its Compose name.

Compose builds the production API and static frontend images. Rebuild after code changes with `docker compose --env-file backend/.env up --build`; use the local Node commands below for frontend hot reload. The frontend image defaults to `http://localhost:8000` for the API. Set `VITE_API_URL` in the shell before building for a non-local API origin, and configure the backend CORS origins to include the frontend origin.

```bash
docker compose --env-file backend/.env up --build
```

In another terminal, create the synthetic demo users and sample project:

```bash
docker compose exec backend python -m scripts.seed_db
```

Open <http://localhost:3000>. Sign in as `annotator@tagflow.ai` using the annotator password you set. The sample document is synthetic. The API and interactive docs are at <http://localhost:8000> and <http://localhost:8000/docs>.

The Compose setup uses the named `tagflow_postgres_data_v16` volume. To stop the app, run `docker compose down`. To also remove this local demo database and its data, run `docker compose down --volumes`.

## Run locally without Docker

Create `backend/.env` as described above and start PostgreSQL with the matching database, user, and password. In a terminal:

```bash
cd backend
python3.13 -m venv .venv
source .venv/bin/activate
python -m pip install --require-hashes -r requirements-dev.lock
alembic upgrade head
python -m scripts.seed_db
uvicorn main:app --reload --port 8000
```

In another terminal:

```bash
cd front
npm ci
npm run dev
```

Open <http://localhost:3000> and sign in as `annotator@tagflow.ai` with the password set in `TAGFLOW_SEED_ANNOTATOR_PASSWORD`.

## Checks

Run frontend checks from `front/`:

```bash
npm run lint
npm run format:check
npm test
npm run build
npm audit --audit-level=high
```

Run backend checks from `backend/`:

```bash
ruff check .
ruff format --check .
pytest
```

The database-backed onboarding test is skipped unless `TAGFLOW_RUN_DB_TESTS=1` is set and an isolated PostgreSQL database is available. GitHub Actions starts its own PostgreSQL service and runs it. CI also applies the Alembic migration to an empty database before running the tests.

## Known gaps

- Bundle analysis and performance budgets are intentionally skipped at this stage; the app is small and has no established performance baseline.
- Browser-based visual and end-to-end tests are deferred until a browser runner is available in CI. The current frontend tests do not replace browser coverage.
- Docker was unavailable in the maintainer's local environment during this maintenance work, so Compose was not run locally. GitHub Actions builds and starts the full Compose stack, checks readiness, and runs its smoke flow.

## Project structure

```text
backend/   FastAPI app, database models, Alembic migrations, and seed script
front/     React and TypeScript app
docs/      Screenshots and project notes
```

See [CONTRIBUTING.md](CONTRIBUTING.md) for the contributor workflow and [SECURITY.md](SECURITY.md) for private vulnerability reports and the history-rewrite status.
The active frontend-to-backend endpoints are listed in [docs/api-route-map.md](docs/api-route-map.md).

## License

MIT. See [LICENSE](LICENSE).

## Contact

For questions or feedback, contact benhandy9@gmail.com.
