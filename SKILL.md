---
name: opspilot-ai-dev
description: >
  Working on the OpsPilot AI full-stack DevOps platform in this repository.
  Use this skill whenever the user asks to add a feature, fix a bug, change
  the UI, add a backend route, adjust permissions, modify theming, write tests,
  or do anything else to this specific codebase. Covers architecture, all
  established patterns, theming rules, RBAC, the streaming chat flow, and
  common pitfalls to avoid.
---

# OpsPilot AI — Developer Skill

## Stack at a glance

| Layer | Tech |
|---|---|
| Frontend | Next.js 14 App Router · Tailwind CSS · Zustand · React Query · axios |
| Backend | FastAPI (async) · SQLAlchemy async + PostgreSQL · Alembic |
| AI | Ollama (phi3:mini) via direct HTTP — no LangChain for inference |
| Vector / RAG | ChromaDB `:8100` — per-user collections `opspilot_user_{id}` |
| Async tasks | Celery + Redis |
| CI | GitHub Actions (`.github/workflows/ci.yml`) — backend pytest + frontend lint+build |

---

## Running the project

```bash
# Recommended: Docker (all services)
docker compose up --build
docker compose exec backend alembic upgrade head   # run migrations
docker compose exec ollama ollama pull phi3:mini   # pull model

# Frontend alone (local)
cd frontend && npm install && npm run dev   # :3000
npm run build && npm run lint              # must both pass before committing

# Backend alone (local)
cd backend
python -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --reload              # :8000

# Tests (no running services required)
cd backend && pytest
```

---

## Backend patterns

### Adding a new route
1. Create `backend/app/api/routes/<domain>.py` with `router = APIRouter(prefix="/<domain>", tags=[...])`.
2. Register in `backend/app/main.py` with `app.include_router(...)`.
3. Use the correct dependency for the endpoint:
   - Any authenticated user: `Depends(get_current_user)` — but prefer `require_feature` for feature-gated routes.
   - Feature-gated: `Depends(require_feature("<feature>"))` (defined in `core/deps.py`).
   - Admin-only: `Depends(require_role(UserRole.ADMIN))`.
4. All three are in `backend/app/core/deps.py`.

### Six feature keys (RBAC)
`chat` · `logs` · `incidents` · `kubernetes` · `aws` · `cost`

Admin users always bypass feature checks. Viewer users need the key in their `permissions` JSON column. `require_feature()` handles both. New feature routes must use it.

### Adding a User model column
1. Add the column to `backend/app/models/user.py`.
2. Add the field to `UserResponse` (and `AdminUserUpdate`/`AdminUserCreate`) in `backend/app/schemas/user.py` — add a `field_validator` with `mode="before"` to coerce NULL to a safe default, since existing rows will have NULL until migrated.
3. Write an idempotent Alembic migration in `backend/alembic/versions/0006_...py` that checks `_has_column` before adding (reuse the helper from migration `0001`).
4. Handle persisting the field in the relevant route (e.g., `api/routes/users.py`).

### Streaming (SSE) endpoints
- Use `StreamingResponse(media_type="text/event-stream")` with an async generator.
- The generator **must** open its own `AsyncSessionLocal()` for any DB writes — the request-scoped `db` dependency is torn down before the stream body finishes.
- Emit frames as `data: <json>\n\n` (the `_sse()` helper in `chat.py`).
- Keep `stream: False` path alive for the confirm-action POST and as a fallback.

### Blocking calls
Wrap all sync I/O (boto3, kubernetes client, ChromaDB) with `asyncio.to_thread()`. This is already done throughout — don't introduce new blocking calls directly in `async def` routes.

### Ollama service
`ollama_service.py` exposes:
- `query_ollama(prompt, system_prompt)` — non-streaming, with retry.
- `stream_ollama(prompt, system_prompt)` — async generator, yields text chunks.
Both apply `_bound()` to truncate prompts to model context limits (defined as `MAX_SYSTEM_PROMPT_CHARS` / `MAX_USER_PROMPT_CHARS`).

### Tests
Fast unit tests live in `backend/tests/` — no running services needed (conftest sets JWT + Fernet env vars). Use `MagicMock()` for SQLAlchemy User objects; `User.__new__(User)` triggers instrumentation errors. Add tests in `test_<module>.py`, following existing patterns in `test_security.py`, `test_feature_permissions.py`, etc.

### Middleware & logging
`main.py` attaches:
- Request-ID middleware (sets `X-Request-ID` header, logs timing).
- Global exception handler → safe JSON 500 (no traceback leaks).
- slowapi rate limit on `POST /api/auth/login` via `app/core/rate_limit.py`.

The `opspilot.audit` logger is reserved for K8s write-action audit lines.

---

## Frontend patterns

### Page layout
Every protected page wraps content in `<PageLayout>` (not `<Sidebar>` + `<main>` directly):

```tsx
import { PageLayout } from "@/components/PageLayout";

export default function MyPage() {
  const user = useRequireFeature("myfeature");   // or useRequireAuth() for always-visible pages
  return (
    <PageLayout>         {/* variant="chat" for h-screen flex-col pages */}
      ...content...
    </PageLayout>
  );
}
```

`PageLayout` reads `useSidebarStore` and sets `marginLeft` via inline style (not Tailwind class) — this avoids the Tailwind JIT issue where dynamic classes are missing from the initial render. Never hardcode `ml-64` on `<main>`.

### Auth guards
- `useRequireAuth()` — auth only, for always-accessible pages (dashboard, settings).
- `useRequireFeature("feature")` — auth + feature check; redirects to `/dashboard` with toast if denied. Use on all 6 feature pages.
- Both hooks live in `src/hooks/`.

### Color system — DO NOT use raw Tailwind accent classes
The app uses **semantic tokens** that flip shade between dark and light themes. Always use these instead of hardcoded Tailwind accent classes:

| Token | Purpose | Tailwind class |
|---|---|---|
| `success` | healthy, resolved, savings | `text-success`, `bg-success/10`, `border-success/20` |
| `warning` | open/pending, degraded | `text-warning` etc. |
| `danger` | error, critical, delete | `text-danger` etc. |
| `info` | neutral status, counts | `text-info` etc. |
| `cpurple` | logs, secondary | `text-cpurple` etc. |
| `corange` | AWS profiles, minor warnings | `text-corange` etc. |
| `ccyan` | statefulsets | `text-ccyan` etc. |
| `cteal` | cost savings | `text-cteal` etc. |

**Never** use `text-emerald-400`, `text-amber-500`, `text-red-400`, `bg-blue-500/10` etc. directly — they break the light theme. Tokens are defined in `globals.css` and registered in `tailwind.config.ts`.

### Existing shared components — always prefer these
| Component | File | When to use |
|---|---|---|
| `<PageLayout>` | `components/PageLayout.tsx` | Every protected page wrapper |
| `<LoadingSpinner>` | `components/LoadingSkeleton.tsx` | Generic loading indicator |
| `<LoadingSkeleton>` | same | Generic shimmer rows |
| `<ListRowsSkeleton>` | same | Incident / log list loading |
| `<TableRowsSkeleton>` | same | K8s resource table loading |
| `<UserCardsSkeleton>` | same | Admin users list loading |
| `<StatCardsSkeleton>` | same | Dashboard stat-card grid |
| `<EmptyState>` | `components/EmptyState.tsx` | Empty list / no-data state |
| `<ErrorCard>` | `components/ErrorCard.tsx` | In-page error with optional retry |
| `<ConfirmDialog>` | `components/ConfirmDialog.tsx` | Destructive action confirmation |

### Sidebar + UI stores
`src/stores/ui.ts` exports:
- `useSidebarStore` — `{ collapsed, toggle, setCollapsed }` (persisted to localStorage).
- `usePaletteStore` — `{ open, openPalette, closePalette, togglePalette }`.
- `initSidebar()` — call once in `providers.tsx` `useEffect` to restore from storage.

`CommandPalette` is mounted globally in `providers.tsx`. To add commands to it, extend the `commands` array in `CommandPalette.tsx`.

### Adding a new page
1. Create `src/app/<route>/page.tsx` as a Client Component.
2. Import `PageLayout` and the appropriate auth hook.
3. Add the route to `allNavItems` in `Sidebar.tsx` with a `feature` key (or `null` for always-visible).
4. Add the feature key to `CommandPalette.tsx`'s `commands` array so it's ⌘K-accessible.
5. Gate the backend route with `require_feature("<feature>")`.

### Theming
- Theme toggled by adding/removing `theme-light` class on `<html>`.
- `--dark-*` scale inverts between themes (high = dark surfaces in dark mode; high = light surfaces in light mode).
- `--primary-*` (indigo) is constant across themes.
- `--c-*` accent tokens flip shade (bright `~400` in dark; darker `~600` in light).
- Inline `style={{ ... }}` for any CSS property that's set dynamically from React state — Tailwind JIT only generates classes present in the *initial* server render, so conditionally-applied classes may be missing in development.

### API layer
`src/lib/api.ts` exports typed API clients per domain (`chatApi`, `logsApi`, `k8sApi`, etc.). Each function returns the axios promise; callers do `.then(r => r.data)`. All response types are typed interfaces in the same file. Add new endpoints here, not inline in page components.

The streaming chat uses `chatApi.stream()` — a `fetch` call (not axios) that reads `response.body.getReader()`. Keep it that way: EventSource can't send `POST` + auth headers.

---

## Key gotchas

- **`AwsCredential` model** must be imported explicitly in `api/routes/aws.py` — it's not re-exported from `models/__init__.py`. Missing this causes a silent 500 on any AWS profile call.
- **Pydantic `from_attributes` + NULL columns**: add a `field_validator(mode="before")` to coerce NULL to the field's default. Without it, rows created before a column was added will fail schema validation.
- **`DB_SCHEMA_STRATEGY=create_all` does not add columns** to existing tables — it only creates missing tables. Always write an Alembic migration when adding columns.
- **Tailwind JIT dynamic classes**: never use `cn(condition ? "w-16" : "w-64")` for values that change after the initial render. Use inline `style` instead.
- **Streaming DB writes**: inside an SSE generator, use a fresh `async with AsyncSessionLocal() as db:` block for any database writes. The request-scoped `db` dependency closes when the handler returns (before the generator finishes).
- **Accent colors**: the light theme uses the same Tailwind token names but CSS-var values are darker. A class like `text-emerald-400` will be too light on a white background. Always use semantic tokens.
