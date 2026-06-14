import logging
import time
import uuid

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from contextlib import asynccontextmanager
from sqlalchemy import text
from app.config import get_settings
from app.db.base import Base
from app.db.session import engine
from app.api.routes import auth, chat, logs, incidents, dashboard, aws, kubernetes, ai_config
from app.api.routes import users, cost, cost_explorer, search, endpoint_monitor, monitor_project, iam
import app.models  # noqa: F401 — registers all ORM models with Base for create_all
from app.services.ollama_service import check_ollama_health
from app.services.bootstrap_users import run_user_bootstrap
from app.core.rate_limit import limiter
from slowapi import _rate_limit_exceeded_handler
from slowapi.errors import RateLimitExceeded

settings = get_settings()

logging.basicConfig(
    level=logging.DEBUG if settings.debug else logging.INFO,
    format="%(asctime)s %(levelname)s [%(name)s] %(message)s",
)
logger = logging.getLogger("opspilot")


@asynccontextmanager
async def lifespan(app: FastAPI):
    if settings.db_schema_strategy == "create_all":
        async with engine.begin() as conn:
            await conn.run_sync(Base.metadata.create_all)
    await run_user_bootstrap()
    yield


app = FastAPI(
    title=settings.app_name,
    description="AI-powered DevOps platform for infrastructure management",
    version="0.1.0",
    lifespan=lifespan,
)

# Rate limiting
app.state.limiter = limiter
app.add_exception_handler(RateLimitExceeded, _rate_limit_exceeded_handler)

# CORS
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins_list(),
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.middleware("http")
async def request_context(request: Request, call_next):
    request_id = request.headers.get("X-Request-ID") or uuid.uuid4().hex[:12]
    request.state.request_id = request_id
    start = time.perf_counter()
    try:
        response = await call_next(request)
    except Exception:
        elapsed = (time.perf_counter() - start) * 1000
        logger.exception("unhandled error rid=%s %s %s after %.0fms",
                         request_id, request.method, request.url.path, elapsed)
        return JSONResponse(
            status_code=500,
            content={"detail": "Internal server error", "request_id": request_id},
            headers={"X-Request-ID": request_id},
        )
    elapsed = (time.perf_counter() - start) * 1000
    logger.info("rid=%s %s %s -> %s %.0fms",
                request_id, request.method, request.url.path, response.status_code, elapsed)
    response.headers["X-Request-ID"] = request_id
    return response


# Routes
app.include_router(auth.router, prefix="/api")
app.include_router(users.router, prefix="/api")
app.include_router(chat.router, prefix="/api")
app.include_router(logs.router, prefix="/api")
app.include_router(incidents.router, prefix="/api")
app.include_router(dashboard.router, prefix="/api")
app.include_router(aws.router, prefix="/api")
app.include_router(kubernetes.router, prefix="/api")
app.include_router(cost.router, prefix="/api")
app.include_router(cost_explorer.router, prefix="/api")
app.include_router(search.router, prefix="/api")
app.include_router(ai_config.router, prefix="/api")
app.include_router(endpoint_monitor.router, prefix="/api")
app.include_router(monitor_project.router, prefix="/api")
app.include_router(iam.router, prefix="/api")


@app.get("/api/health")
async def health_check():
    db_ok = False
    db_error = None
    try:
        async with engine.connect() as conn:
            await conn.execute(text("SELECT 1"))
        db_ok = True
    except Exception as e:
        db_error = str(e)

    redis_ok = False
    redis_error = None
    try:
        import redis  # type: ignore
        r = redis.from_url(settings.redis_url, socket_connect_timeout=2, socket_timeout=2)
        redis_ok = bool(r.ping())
    except Exception as e:
        redis_error = str(e)

    ollama_ok = False
    try:
        ollama_ok = await check_ollama_health()
    except Exception:
        ollama_ok = False

    overall = "healthy" if (db_ok and redis_ok) else "degraded"
    return {
        "status": overall,
        "app": settings.app_name,
        "checks": {
            "db": {"ok": db_ok, "error": db_error},
            "redis": {"ok": redis_ok, "error": redis_error},
            "ollama": {"ok": ollama_ok},
        },
    }
