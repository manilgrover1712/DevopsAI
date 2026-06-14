# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

### Docker (recommended)
```bash
docker compose up --build          # Start all services
docker compose down -v             # Full teardown (wipes data)
docker compose exec backend alembic upgrade head  # Run migrations non-destructively
docker compose exec ollama ollama pull phi3:mini  # Pull AI model
```

### Backend (local)
```bash
cd backend
python -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --reload      # Starts on :8000
```

### Frontend (local)
```bash
cd frontend
npm install
npm run dev        # Starts on :3000
npm run build
npm run lint
```

### Backend tests
```bash
cd backend
pytest                      # fast unit tests in backend/tests/ (no services needed)
pytest tests/test_security.py::test_access_token_roundtrip  # single test
```

### Smoke test
```bash
export SMOKE_ADMIN_PASSWORD='your-bootstrap-password'
python scripts/smoke_api.py
```

### Alembic migrations
```bash
cd backend
alembic upgrade head
alembic revision --autogenerate -m "description"
```

## Architecture

This is a full-stack AI-powered DevOps platform ("OpsPilot AI") with:
- **Frontend**: Next.js 14 App Router, Tailwind CSS, Zustand (auth/theme state), React Query, axios
- **Backend**: FastAPI (async), SQLAlchemy async + PostgreSQL, Alembic migrations
- **AI**: Ollama (phi3:mini by default) via `ollama_service.py`, LangChain not used for inference — direct Ollama HTTP calls
- **Vector/RAG**: ChromaDB (`:8100`) — per-user collections named `opspilot_user_{id}`; chat Q&A is indexed and retrieved as RAG context
- **Async tasks**: Celery + Redis for long-running log analysis and AWS cost scans
- **Services**: Redis (:6379), Ollama (:11434), ChromaDB (:8100)

### Backend layout (`backend/app/`)
- `main.py` — FastAPI app, CORS, route registration, lifespan (runs `create_all` or skips based on `DB_SCHEMA_STRATEGY`)
- `config.py` — `Settings` via pydantic-settings, loaded once with `@lru_cache`
- `api/routes/` — one file per domain: `auth`, `users`, `chat`, `logs`, `incidents`, `dashboard`, `aws`, `kubernetes`, `cost`, `cost_explorer`, `search`
- `core/deps.py` — `get_current_user` / `require_role(*roles)` FastAPI dependencies for JWT auth + RBAC
- `core/action_tokens.py` — short-lived JWT tokens that encode a proposed Kubernetes action for the confirm→execute flow
- `services/ai_service.py` — builds system prompts and calls `query_ollama`; injects live K8s context and ChromaDB RAG context
- `services/tool_router.py` — regex-based parser that detects actionable phrases (scale/restart deployment, get logs, list unhealthy pods) and returns a `ProposedAction`
- `services/tool_executor.py` — executes confirmed `ProposedAction` objects against the Kubernetes API
- `services/vector_service.py` — ChromaDB read/write helpers; `index_document` / `build_rag_context`
- `services/aws_session.py` — builds `boto3.Session` from either a named profile or explicit credentials
- `services/cost_explorer_service.py` / `cost_report_sync.py` / `cost_service.py` — AWS Cost Explorer integration
- `services/bootstrap_users.py` — creates/promotes the admin user on startup from `BOOTSTRAP_ADMIN_EMAIL/PASSWORD`
- `tasks/celery_tasks.py` — async Celery tasks for log analysis and cost scans
- `models/` — SQLAlchemy ORM models (User, ChatMessage, Log, Incident, AwsCredential, CostReport)
- `schemas/` — Pydantic v2 schemas for request/response; `schemas/tools.py` defines `ProposedAction` and `ActionPlan`

### Frontend layout (`frontend/src/`)
- `app/` — Next.js App Router pages: `dashboard`, `chat`, `logs`, `incidents`, `kubernetes`, `aws`, `aws/cost`, `admin/users`, `settings`, `login`
- `lib/api.ts` — axios instance with JWT interceptor (reads from `localStorage`) and 401→redirect; exports typed API clients per domain
- `stores/auth.ts` — Zustand store; token stored in `localStorage`
- `stores/theme.ts` — Zustand store for dark/light theme
- `components/Sidebar.tsx` — main navigation; role-aware (admin-only items hidden from viewers)

### Chat → Action flow
1. `POST /api/chat/stream` (SSE) is the primary path — streams `token` frames for plain chat, or a single `action` frame for K8s intents. `POST /api/chat` (non-streaming) remains for the confirm-action path and as a fallback.
2. `tool_router.propose_action()` regex-matches for K8s intents → returns `ProposedAction` or `None`
3. If action proposed: create a signed `action_token` (JWT), return plan markdown + token to UI
4. UI shows confirmation dialog; user confirms → `POST /api/chat` with `confirm_action=true` + `action_token`
5. Backend decodes token, validates user ownership, calls `tool_executor.execute_action(action, actor_id)` — which validates the target deployment exists and writes an audit-log line (`opspilot.audit` logger)
6. Write actions gated by `ENABLE_K8S_WRITE_ACTIONS` env var

Streaming detail: `ollama_service.stream_ollama()` consumes Ollama's newline-delimited JSON; the SSE endpoint persists the `ChatMessage` and indexes to ChromaDB inside the generator using a fresh `AsyncSessionLocal()` (streamed responses outlive the request-scoped `db` dependency). The frontend consumes it via `fetch` + `ReadableStream` in `chatApi.stream()` (lib/api.ts), not axios/EventSource (need POST + auth header).

### Cross-cutting backend middleware
`main.py` adds a request-id + timing middleware (`X-Request-ID` header), a global `Exception` handler returning a safe JSON 500, and slowapi rate limiting (`app/core/rate_limit.py`) applied to `POST /api/auth/login` (`@limiter.limit`). Frontend route protection is centralized in the `useRequireAuth` hook (`src/hooks/`), not Next middleware — the JWT lives in localStorage, which server middleware can't read.

### RBAC
Two roles: `admin` and `viewer`. No public registration. First user bootstrapped via env vars. Admins can create/manage users at `/admin/users`. Use `require_role(UserRole.admin)` dependency for admin-only routes.

### Schema management
- `DB_SCHEMA_STRATEGY=create_all` (default/dev): tables created on startup via `Base.metadata.create_all`
- `DB_SCHEMA_STRATEGY=none` (production): use Alembic exclusively
- Alembic migrations live in `backend/alembic/versions/` and are idempotent (check for column/index existence before adding)

### AWS credentials
Stored encrypted at rest using Fernet (`CREDENTIAL_ENCRYPTION_KEY`). If key is empty, saving credentials is blocked. The backend also mounts `~/.aws` and `~/.kube` read-only for profile-based access.

### Key env vars
| Variable | Purpose |
|---|---|
| `BOOTSTRAP_ADMIN_EMAIL` / `BOOTSTRAP_ADMIN_PASSWORD` | Seeds first admin user |
| `CREDENTIAL_ENCRYPTION_KEY` | Fernet key for AWS secret encryption (generate with `python -c "from cryptography.fernet import Fernet; print(Fernet.generate_key().decode())"`) |
| `ENABLE_K8S_WRITE_ACTIONS` | Gate for K8s scale/restart (default `true`) |
| `OLLAMA_MODEL` | Model name (default `phi3:mini`) |
| `DB_SCHEMA_STRATEGY` | `create_all` (dev) or `none` (prod+Alembic) |
| `JWT_SECRET_KEY` | Must be changed in production |
