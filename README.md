# Tagflow

Tagflow is a text annotation app for preparing machine-learning datasets. Select spans of text, assign labels, and save annotations. Batch annotation can request AI suggestions across selected documents.

![Creating Garden notes, uploading sample.txt, labeling two passages as neutral and positive, and reviewing the exported CSV](docs/tagflow-demo.gif)

The CSV contains one row per saved passage, with its label and position in the source text. [Try the sample walkthrough](#first-five-minutes-annotate-a-sample-document)

![Tagflow annotator with “growing” selected and its positive label in the saved annotations list](docs/tagflow-annotator.png)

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

- Docker Desktop on macOS or Windows, or Docker Engine with the Docker Compose plugin v2.17 or newer on Linux. See [Docker installation](https://docs.docker.com/get-started/get-docker/) and [Compose installation](https://docs.docker.com/compose/install/).
- Make and OpenSSL for the Compose walkthrough. On Windows, run the commands from WSL 2 with Docker Desktop integration enabled.
- Ports 3000, 5432, and 8000 available on your machine.
- Python 3.13, Node.js 24, and PostgreSQL 16 only when running without Docker Compose.
- OpenAI API key only for AI suggestions; manual annotation works without one.

## First five minutes: annotate a sample document

From a terminal, clone the repository and enter its directory:

```bash
git clone https://github.com/benhandy/tagflow.git
cd tagflow
```

This walkthrough needs Docker Compose v2.17 or newer, Make, and OpenSSL. Start Docker Desktop (or the Docker Engine service on Linux), then confirm `docker compose version` reports v2.17 or newer. It does not need local Python, Node.js, PostgreSQL, or an OpenAI key. The first image build can take longer than five minutes.

1. Create your local settings file from the repository root:

   ```bash
   make env
   ```

2. Open `backend/.env`. Replace the `POSTGRES_PASSWORD` placeholder and set `SECRET_KEY`. Uncomment `TAGFLOW_SEED_ADMIN_PASSWORD` and `TAGFLOW_SEED_ANNOTATOR_PASSWORD` and set both. Run `openssl rand -hex 32` four times, using a different output for each setting. Leave `OPENAI_API_KEY` blank. Never commit `backend/.env`.
3. Build and start the stack, then add the synthetic sample project and users:

   ```bash
   docker compose --env-file backend/.env up --build -d --wait
   docker compose --env-file backend/.env exec backend python -m scripts.seed_db
   ```

4. Open <http://localhost:3000>. On **Sign in to Tagflow**, enter `annotator@tagflow.ai` in **Email** and the value you set for `TAGFLOW_SEED_ANNOTATOR_PASSWORD` in **Password**, then choose **Sign in**. The seed creates **Sample Project**; choose **New project** to follow this upload walkthrough.
5. On **New project**, enter a name in **Project name** and choose **Create project**. The project page heading is the name you entered; there is no fixed “Project” heading.
6. Under **Upload a document**, choose a file in **Text file**. If you do not have one ready, select [`samples/sample.txt`](samples/sample.txt) from the cloned repository (the path is relative to the `tagflow` directory). Then select **Upload and annotate**. Each file must be `.txt`, valid UTF-8, and no larger than 1 MiB. A filename without the `.txt` extension shows **Choose a .txt file.** A `.txt` file with a rejected detected content type shows **That file isn't recognized as plain text. Choose a plain-text .txt file.** A file over the size limit shows **Choose a file no larger than 1 MiB.** The browser checks type and size before upload, and the server enforces the same limits. A non-UTF-8 file shows **The file must contain valid UTF-8 text.**
7. Upload opens **Document Annotation**. The sample uses **positive**, **negative**, and **neutral** as starter labels; they illustrate this walkthrough, not the range of work Tagflow can represent. Select a span of text, then choose one of those label buttons. When the annotation list is empty, its instruction reads **Select text, choose a label, then select Save Annotations.** Choose **Save Annotations** to save; the page returns to the project and shows **Annotations saved.** The status text before saving is **Unsaved changes. Additions and removals persist when you save.** To check the saved annotation, return to **Documents (1)** and select the document preview (accessible name: **Open document for annotation**).
8. After saving, select **View project annotations** and use **Filter by label** to inspect saved spans across documents. Select **Download project CSV** to get all saved spans for spreadsheet review or scripted import. Manual annotation and export work with `OPENAI_API_KEY` blank.
9. Stop the app with `docker compose --env-file backend/.env down`. This preserves the local database volume.

The CSV has one row per human-saved span. Its columns are stable for imports: `document_id`, `document_name`, `excerpt`, `label`, `start`, `end`, `confidence`, `source`, and `saved_at`. The file is UTF-8 with a byte order mark for spreadsheet compatibility. Formula-like text cells are prefixed with an apostrophe for safe spreadsheet use. `saved_at` is the UTC save time of the document's annotation set. Per-span timestamps would require a data-model change and aren't planned.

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
- The `compose-smoke` CI job runs the Chromium Playwright walkthrough through saving, viewing the project dataset, downloading its CSV, and reopening the saved annotation. The output screens still need manual review. Visual layout, responsive rendering, other browsers, and real OpenAI calls are outside this check.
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
