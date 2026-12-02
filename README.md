# Tagflow

Tagflow is a text annotation app for preparing machine-learning datasets. Select spans of text, assign labels, and save annotations; batch annotation can suggest labels across selected documents.

![Tagflow sign-in screen](docs/tagflow-login.png)

The screenshot shows the current sign-in view. The app expects accounts and project data in its database; this repository does not provide a public demo account.

## What it does

- Sign in and browse available projects and their documents.
- Select text spans and assign labels from the project schema.
- Save manual annotations.
- Select multiple documents and request AI annotations with GPT-3.5 Turbo or GPT-4.

The current interface focuses on reviewing existing text projects. Project creation and document uploads are not exposed in the UI. Accounts must already exist in the database; the first-user setup flow is not documented as a fresh-install path.

## How it fits together

```mermaid
flowchart LR
  A[React + TypeScript UI] -->|authenticated API requests| B[FastAPI]
  B --> C[(PostgreSQL)]
  B -->|batch annotation| D[OpenAI API]
```

### Technical choices

- React and TypeScript keep the annotation interface separate from the API; Tailwind CSS supplies the UI styling.
- FastAPI exposes the application endpoints, with PostgreSQL holding project, document, and annotation data.
- Human span labels remain editable. AI batch annotations are a separate suggestion path that uses an OpenAI model.
- The app is organized around a persistent database, so it is not a self-contained, zero-setup demo.

## Requirements

- Python 3.13
- Node.js 24 (see `front/.nvmrc`)
- PostgreSQL
- An OpenAI API key only when using AI annotation; manual annotation works without it

The backend expects an initialized Tagflow database. The repository includes migration and seed-related code, but does not yet document a complete, verified fresh-install flow. Review the schema, authentication, and seed scripts before using them with non-demo data.

To run the optional seed script, set unique `TAGFLOW_SEED_ADMIN_PASSWORD` and `TAGFLOW_SEED_ANNOTATOR_PASSWORD` values in `backend/.env`; the script has no built-in passwords.

## Run locally

### Backend

Start PostgreSQL, then create `backend/.env` with your connection details and keys:

```dotenv
POSTGRES_SERVER=localhost
POSTGRES_PORT=5432
POSTGRES_USER=tagflow
POSTGRES_PASSWORD=change-this-password
POSTGRES_DB=tagflow
OPENAI_API_KEY=your-openai-api-key
SECRET_KEY=
```

Generate `SECRET_KEY` with `python -c 'import secrets; print(secrets.token_urlsafe(32))'` and keep it stable between restarts. The backend refuses to start without a generated secret. An account must already exist in the database, along with any projects and documents you want to review.

Install and start the backend:

```bash
cd backend
python -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
uvicorn main:app --reload --port 8000
```

The API is available at `http://localhost:8000`; interactive API documentation is at `http://localhost:8000/docs`.

### Frontend

In another terminal:

```bash
cd front
npm ci
npm run dev
```

For the default local API address, no frontend environment file is needed. To use a different backend, copy `front/.env.example` to `front/.env` and set `VITE_API_URL`. `REACT_APP_API_URL` is also accepted for existing local setups.

Open `http://localhost:3000`.

Build the frontend for deployment with:

```bash
npm run build
```

The frontend uses Vite, React 18, React Router 7, and Axios 1. Its build checks TypeScript before creating the optimized bundle in `front/dist`.

## Project structure

```text
backend/   FastAPI app, database models, and annotation services
front/     React and TypeScript app
docs/      Project screenshots
```

## Contributing

Open an issue to discuss a larger change, then submit a pull request with a focused description and the checks you ran.

## License

MIT. See [LICENSE](LICENSE).

## Contact

For questions or feedback, contact benhandy9@gmail.com.
