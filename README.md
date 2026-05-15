# OpsPilot AI — DevOps Intelligence Platform

AI-powered DevOps platform combining Infrastructure Chat, Log Analyzer, Incident Management, and AWS Cost Optimization.

## Tech Stack

- **Frontend**: Next.js 14, Tailwind CSS, React Query, Zustand
- **Backend**: FastAPI, SQLAlchemy (async), PostgreSQL
- **AI**: Ollama (phi3:mini), LangChain, ChromaDB
- **Infrastructure**: Docker Compose, Redis, Celery

## Quick Start

### Prerequisites
- Docker & Docker Compose
- (Optional) Ollama installed locally

### Run with Docker Compose

```bash
docker compose up --build
```

Services:
- Frontend: http://localhost:3000
- Backend API: http://localhost:8000
- API Docs: http://localhost:8000/docs
- Ollama: http://localhost:11434

### Pull the AI Model

After starting Ollama, pull the model:

```bash
docker compose exec ollama ollama pull phi3:mini
```

To use a different model, set `OLLAMA_MODEL` (in `.env` or via Docker Compose env).

### Local Development (without Docker)

**Backend:**
```bash
cd backend
python -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --reload
```

**Frontend:**
```bash
cd frontend
npm install
npm run dev
```

## API Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | /api/auth/register | Register user |
| POST | /api/auth/login | Login |
| GET | /api/auth/me | Current user |
| POST | /api/chat | Send chat message |
| GET | /api/chat/history | Chat history |
| POST | /api/logs/upload | Upload logs |
| POST | /api/logs/analyze | AI log analysis |
| GET | /api/logs | List logs |
| POST | /api/incidents | Create incident |
| GET | /api/incidents | List incidents |
| PATCH | /api/incidents/:id | Update incident |
| POST | /api/incidents/:id/rca | Generate AI RCA |
| GET | /api/dashboard/summary | Dashboard stats |

## Environment Variables

Copy `.env.example` to `.env` and configure as needed.

Notes:
- Set `CREDENTIAL_ENCRYPTION_KEY` to enable encrypted-at-rest storage for AWS secret keys (required for saving AWS credentials).
- `DB_SCHEMA_STRATEGY=create_all` is dev-friendly; in production, set `DB_SCHEMA_STRATEGY=none` and manage schema with Alembic.

## Troubleshooting

- If the backend starts returning 500s after a schema change, your existing Postgres volume may be missing new columns.
  - Fast reset (dev only, wipes data): `docker compose down -v && docker compose up --build`
  - Non-destructive upgrade: `docker compose exec backend alembic upgrade head`

## Smoke test

Run a quick end-to-end check against a local stack:

```bash
python scripts/smoke_api.py
```

## MVP Features

- [x] JWT Authentication with RBAC
- [x] Dashboard with system overview
- [x] AI Infrastructure Chat (ChatGPT-like UI)
- [x] Log Upload & AI Analysis
- [x] Incident Management with AI-generated RCA

## Phase 2: Safe Infra Actions (Kubernetes)

The chat supports a **propose → confirm → execute** flow for a small set of Kubernetes operations:
- Scale a Deployment (e.g. “Scale api to 3 replicas in namespace prod”)
- Rollout restart a Deployment
- Fetch Pod logs
- List unhealthy pods

All write actions require confirmation in the UI and can be disabled with `ENABLE_K8S_WRITE_ACTIONS=false`.
