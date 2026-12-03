# Contributing

Thanks for helping improve Tagflow. Keep changes focused and include a test when behavior changes.

## Local setup

Follow the fresh install steps in [README.md](README.md). The supported runtimes are Python 3.13, Node.js 24, and PostgreSQL 16. Use synthetic content and credentials while developing.

## First 30 minutes

1. **Minutes 0–5:** Install Python 3.13, Node.js 24, Make, and Docker Compose v2. Clone the repository and run `make help` to see the common tasks.
2. **Minutes 5–12:** Run `make setup`. It creates `backend/.env` from `backend/.env.example` only when no local file exists, then installs the hash-locked Python and npm dependencies. Edit `backend/.env`: set a local database password, generate a `SECRET_KEY` with `python -c 'import secrets; print(secrets.token_urlsafe(32))'`, and set unique `TAGFLOW_SEED_ADMIN_PASSWORD` and `TAGFLOW_SEED_ANNOTATOR_PASSWORD` values. Keep `OPENAI_API_KEY` empty for the initial walkthrough. Never commit `backend/.env`.
3. **Minutes 12–18:** Run `make up`, then `make seed`. Open <http://localhost:3000> and sign in as `annotator@tagflow.ai` with the annotator password from your local env file. `make up` starts the production-built local Compose stack in the background; use `make logs` to inspect service output.
4. **Minutes 18–23:** Open the synthetic sample document, select “Avery Lane,” assign the `PERSON` label, and save. Manual annotation does not require an AI key. AI suggestions intentionally return a clear “not configured” response while `OPENAI_API_KEY` is blank.
5. **Minutes 23–30:** Run `make check` for the frontend and backend gates. `make verify-compose` validates Compose settings and builds the images; GitHub CI also starts the full Compose stack against its isolated services. For live code reload, start `make api-dev` and `make web-dev` in separate terminals after configuring a local PostgreSQL server as described in the README.

`make down` stops the local services and preserves the PostgreSQL data volume. The Makefile has no target that deletes volumes or local data.

## Browser end-to-end check

The Chromium Playwright test exercises sign-in, project creation, `.txt` upload,
text selection, labeling, saving, and reopening the saved annotation against the
Compose app. It uses the synthetic annotator account and does not require an
OpenAI key. Run it locally with Docker Compose available:

```bash
make up
make seed
cd front
npm ci
npx playwright install chromium
set -a
. ../backend/.env
set +a
npm run test:e2e
```

The test reads `TAGFLOW_SEED_ANNOTATOR_PASSWORD` from the environment loaded
from `backend/.env`. It does not print credentials. CI runs the same test in the
existing `compose-smoke` job after starting and seeding its ephemeral Compose
stack.

If you change the onboarding flow, update `front/e2e/onboarding.spec.ts`.

## Releases

Keep upcoming changes under `[Unreleased]` in [CHANGELOG.md](CHANGELOG.md). When
preparing a release, move those entries under a dated `X.Y.Z` heading, add a
fresh `[Unreleased]` section, and create an annotated `vX.Y.Z` tag on a merged
`main` commit after all required checks pass. Publish the matching GitHub Release
using that changelog section. Do not move or recreate a published tag.

The `v0.1.0` release followed this process successfully: the changelog entry was
prepared and reviewed through a pull request, all four required checks passed on
the tagged `main` commit, and the GitHub release was marked as a pre-release.
The Compose smoke check first hit a transient connection reset (curl exit 56);
rerunning it passed. A separate follow-up will add a readiness wait to reduce
that startup flake; reruns do not waive a required check.

## Before opening a pull request

Install pre-commit and enable the local secret scan once per clone:

```bash
python -m pip install pre-commit
pre-commit install
```

The hook scans staged changes before each commit. GitHub Actions also scans the full pull request history with Gitleaks. These checks complement credential rotation; they cannot remove secrets from old Git history.

The same pre-commit hook runs the frontend TypeScript check when staged files include `front/src/**`, TypeScript files, or a `tsconfig*.json` file. Docs-only and backend-only commits skip it. If an urgent commit must bypass local hooks, use `git commit --no-verify`; CI still enforces the frontend typecheck as part of `npm run build`.

Run the frontend checks from `front/`:

```bash
npm ci
npm run lint
npm run format:check
npm run typecheck
npm test
npm run build
npm audit --audit-level=high
```

Run the backend checks from `backend/`:

```bash
python -m pip install --require-hashes -r requirements-dev.lock
ruff check .
ruff format --check .
mypy --config-file mypy.ini
pytest
```

The backend mypy gate currently checks the 12 modules listed in
`backend/mypy.ini`. The rest of the backend has existing type errors and is
outside this initial gate; expand the checked file list as those modules are
made type-clean.

After `make setup`, `make check` runs the frontend and backend checks together. Use `make frontend-check` or `make backend-check` to run one side, and `make route-map-check` for the API documentation check alone. The Compose validation and image build target is `make verify-compose`.

Run the frontend TypeScript check on demand with `make typecheck`.

GitHub Actions also reports backend coverage. The initial 20% target is informational only while the test suite grows; falling below it produces a warning, not a failed check.

The integration test uses the isolated local `tagflow_test` PostgreSQL database and role. Create them idempotently with `make test-db` (the command requires a local PostgreSQL administrator connection through `psql -d postgres`). This target creates no objects outside that named test database, does not drop data, and sets the local test role password to the non-production value already used by the test configuration. Then, from `backend/`, apply migrations and run the database-backed test:

```bash
POSTGRES_SERVER=127.0.0.1 POSTGRES_PORT=5432 POSTGRES_USER=tagflow_test \\
POSTGRES_PASSWORD=test-only-database-password POSTGRES_DB=tagflow_test \\
SECRET_KEY=test-only-signing-key-with-32-characters \\
.venv/bin/alembic upgrade head

TAGFLOW_RUN_DB_TESTS=1 \\
POSTGRES_SERVER=127.0.0.1 POSTGRES_PORT=5432 POSTGRES_USER=tagflow_test \\
POSTGRES_PASSWORD=test-only-database-password POSTGRES_DB=tagflow_test \\
SECRET_KEY=test-only-signing-key-with-32-characters \\
.venv/bin/pytest tests/test_manual_annotation_flow.py
```

The nullable `documents.filename` migration is additive; downgrading it drops filenames saved after it was applied.

Never point integration tests at a database with useful data. The target does not delete or reset the test database; use it only for disposable synthetic test data.

## Application data inspection

Inspect application rows only in an explicitly configured development database or CI's isolated PostgreSQL service; never use production data for maintenance checks. Repository env examples are placeholders, and make test-db creates a disposable integration-test database, not a copy of application data. When no development or CI database is available, record existing application rows as unverified and do not infer ownership or backfill them.

## Dependencies

Keep `front/package-lock.json` committed and use `npm ci` for installs. When Python dependency declarations change, update both hashed lockfiles (`requirements.lock` and `requirements-dev.lock`) with pip-tools, then verify a clean install using `pip install --require-hashes`.

## Pull requests

- Explain the behavior change and any setup or migration impact.
- Include screenshots for visible interface changes, using synthetic data.
- Confirm that lint, formatting, tests, build, and dependency checks pass.
- Do not include `.env` files, credentials, customer data, or employer material.
