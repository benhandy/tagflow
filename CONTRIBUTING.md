# Contributing

Thanks for helping improve Tagflow. Keep changes focused and include a test when behavior changes.

## Local setup

Follow the fresh install steps in [README.md](README.md). The supported runtimes are Python 3.13, Node.js 24, and PostgreSQL 16. Use synthetic content and credentials while developing.

## Before opening a pull request

Install pre-commit and enable the local secret scan once per clone:

```bash
python -m pip install pre-commit
pre-commit install
```

The hook scans staged changes before each commit. GitHub Actions also scans the full pull request history with Gitleaks. These checks complement credential rotation; they cannot remove secrets from old Git history.

Run the frontend checks from `front/`:

```bash
npm ci
npm run lint
npm run format:check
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

The backend mypy gate currently checks the eight modules listed in
`backend/mypy.ini`. The rest of the backend has existing type errors and is
outside this initial gate; expand the checked file list as those modules are
made type-clean.

GitHub Actions also reports backend coverage. The initial 20% target is informational only while the test suite grows; falling below it produces a warning, not a failed check.

The integration test needs a fresh, isolated PostgreSQL database. Set its connection variables and `TAGFLOW_RUN_DB_TESTS=1`, apply migrations with `alembic upgrade head`, then run `pytest`. Never point the integration test at a database with useful data.

## Dependencies

Keep `front/package-lock.json` committed and use `npm ci` for installs. When Python dependency declarations change, update both hashed lockfiles (`requirements.lock` and `requirements-dev.lock`) with pip-tools, then verify a clean install using `pip install --require-hashes`.

## Pull requests

- Explain the behavior change and any setup or migration impact.
- Include screenshots for visible interface changes, using synthetic data.
- Confirm that lint, formatting, tests, build, and dependency checks pass.
- Do not include `.env` files, credentials, customer data, or employer material.
