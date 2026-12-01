# Tagflow

Tagflow is a text annotation app for preparing machine learning datasets. It uses a React and TypeScript frontend, a FastAPI backend, PostgreSQL, and OpenAI for batch annotation.

## Current workflow

- Sign in and browse available projects and their documents.
- Select text spans and assign labels from the project schema.
- Save manual annotations.
- Select multiple documents and request AI annotations with GPT-3.5 Turbo or GPT-4.

The current interface works with text documents. Project creation and document uploads are not available in the UI. Accounts must already exist in the database; there is no supported sign-up or first-user setup flow yet.

## Requirements

- Python 3.9 or later
- Node.js 16 or later
- PostgreSQL
- An OpenAI API key (required by backend settings; used for batch annotation)

The backend expects an initialized Tagflow database. This repository does not yet include a complete fresh-install migration or database seeding flow.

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
SECRET_KEY=replace-with-a-stable-random-secret
```

Keep `SECRET_KEY` stable between restarts so existing login tokens remain valid. The account, project, and document records must already be present in the database.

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

Open `http://localhost:3000`. To use a different backend, set `REACT_APP_API_URL` in `front/.env`; the default is `http://localhost:8000`.

Build the frontend for deployment with:

```bash
npm run build
```

## API routes used by the app

- `POST /api/v1/auth/token` — sign in
- `GET /api/projects` and `GET /api/projects/{project_id}` — list and load projects
- `GET /api/projects/{project_id}/documents` — list project documents
- `GET /api/documents/{document_id}` — load a document
- `GET` and `PUT /api/documents/{document_id}/annotations` — read and save manual annotations
- `POST /api/annotations/batch/{project_id}` — annotate selected documents with AI

## Project structure

```text
backend/   FastAPI app, database models, and annotation services
front/     React and TypeScript app
```

## Contributing

Open an issue to discuss a larger change, then submit a pull request with a focused description and the checks you ran.

## License

MIT. See [LICENSE](LICENSE).

## Contact

For questions or feedback, contact benhandy9@gmail.com.
