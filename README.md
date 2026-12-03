# Tagflow

Tagflow is a text annotation app for preparing machine-learning datasets. Select spans of text, assign labels, and save annotations. Batch annotation can request AI suggestions across selected documents.

![Tagflow sign-in screen](docs/tagflow-login.png)

The app runs locally with synthetic sample data. There is no public demo account.

## What it does

- Sign in and browse projects and documents.
- Select text spans and assign labels from a project schema.
- Save manual annotations without an AI key.
- Request AI annotations with an OpenAI API key.

Projects can be created and UTF-8 `.txt` documents uploaded through the UI. Manual annotations can be saved without an AI key.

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

## First five minutes: annotate a sample document

This walkthrough needs Docker Compose v2 and Make. It does not need local Python, Node.js, PostgreSQL, or an OpenAI key. The first image build can take longer than five minutes.

1. Create your local settings file:

   ```bash
   make env
   ```

2. Open `backend/.env`. Set `POSTGRES_PASSWORD`, `SECRET_KEY`, `TAGFLOW_SEED_ADMIN_PASSWORD`, and `TAGFLOW_SEED_ANNOTATOR_PASSWORD` to unique local values. Generate a value with `openssl rand -hex 32` and use a new value for each setting. Leave `OPENAI_API_KEY` blank for this walkthrough. Never commit `backend/.env`.
3. Build and start the app, then add the synthetic sample project and users:

   ```bash
   make up
   make seed
   ```

4. Open <http://localhost:3000>. On **Sign in to Tagflow**, enter `annotator@tagflow.ai` in **Email**, enter your `TAGFLOW_SEED_ANNOTATOR_PASSWORD` value in **Password**, and choose **Sign in**. On **Projects**, choose **New project**.
5. On **New project**, enter a name in **Project name** and choose **Create project**. The project page heading is the name you entered; there is no fixed “Project” heading.
6. Under **Upload a document**, choose a file in **Text file** (no file handy? use [`samples/sample.txt`](samples/sample.txt)), then select **Upload and annotate**. Each file must be `.txt`, valid UTF-8, and no larger than 1 MiB. A filename without the `.txt` extension shows **Choose a .txt file.** A `.txt` file with a rejected detected content type shows **That file isn't recognized as plain text. Choose a plain-text .txt file.** A file over the size limit shows **Choose a file no larger than 1 MiB.** The browser checks type and size before upload, and the server enforces the same limits. A non-UTF-8 file shows **The file must contain valid UTF-8 text.**
7. Upload opens **Document Annotation**. The sample uses **positive**, **negative**, and **neutral** as starter labels; they illustrate this walkthrough, not the range of work Tagflow can represent. Select a span of text, then choose one of those label buttons. When the annotation list is empty, its instruction reads **Select text, choose a label, then select Save Annotations.** Choose **Save Annotations** to save; the page returns to the project and shows **Annotations saved.** The status text before saving is **Unsaved changes. Additions and removals persist when you save.** To check the saved annotation, return to **Documents (1)** and select the document preview (accessible name: **Open document for annotation**).
8. Manual annotation works with `OPENAI_API_KEY` blank. Stop the app with `make down`; this preserves the local database volume.

## Docker Compose details

Compose builds the production API and static frontend images. The backend applies Alembic migrations at startup and connects to the Compose database service. The API and interactive docs are at <http://localhost:8000> and <http://localhost:8000/docs>.

The backend validates required settings before startup. Redis host and port are optional and default to localhost. The batch AI endpoint accepts 1–20 document UUIDs and is limited to 10 requests per minute per client IP by default (`AI_REQUESTS_PER_MINUTE`). This limit is process-local; multi-worker deployments need shared rate-limit storage. Behind a reverse proxy, configure trusted client IP handling before relying on per-IP limits.

The frontend image defaults to `http://localhost:8000` for the API. For a non-local API origin, set `VITE_API_URL` when building and configure the backend CORS origins to include the frontend origin. The Compose database uses the named `tagflow_postgres_data_v16` volume. To delete that local database and its data, run `docker compose --env-file backend/.env down --volumes`.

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
- The `compose-smoke` CI job runs a Chromium Playwright flow that signs in, creates a project, uploads a `.txt` file, selects a known text range, labels and saves it, then reopens the document to verify the saved annotation. It does not check visual layout or responsive rendering, test other browsers, or call OpenAI; the CI OpenAI key is blank. No manual browser review has been recorded.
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
