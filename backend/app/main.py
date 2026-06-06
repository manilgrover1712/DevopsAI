from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from contextlib import asynccontextmanager
from sqlalchemy import text
from app.config import get_settings
from app.db.base import Base
from app.db.session import engine
from app.api.routes import auth, chat, logs, incidents, dashboard, aws, kubernetes, ai_config
import app.models  # noqa: F401 — registers all ORM models with Base for create_all
from app.services.ollama_service import check_ollama_health

settings = get_settings()


@asynccontextmanager
async def lifespan(app: FastAPI):
    if settings.db_schema_strategy == "create_all":
        async with engine.begin() as conn:
            await conn.run_sync(Base.metadata.create_all)
    yield


app = FastAPI(
    title=settings.app_name,
    description="AI-powered DevOps platform for infrastructure management",
    version="0.1.0",
    lifespan=lifespan,
)

# CORS
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins_list(),
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Routes
app.include_router(auth.router, prefix="/api")
app.include_router(chat.router, prefix="/api")
app.include_router(logs.router, prefix="/api")
app.include_router(incidents.router, prefix="/api")
app.include_router(dashboard.router, prefix="/api")
app.include_router(aws.router, prefix="/api")
app.include_router(kubernetes.router, prefix="/api")
app.include_router(ai_config.router, prefix="/api")


@app.get("/api/health")
async def health_check():
    # Database
    db_ok = False
    db_error = None
    try:
        async with engine.connect() as conn:
            await conn.execute(text("SELECT 1"))
        db_ok = True
    except Exception as e:
        db_error = str(e)

    # Redis (optional)
    redis_ok = False
    redis_error = None
    try:
        import redis  # type: ignore

        r = redis.from_url(settings.redis_url, socket_connect_timeout=2, socket_timeout=2)
        redis_ok = bool(r.ping())
    except Exception as e:
        redis_error = str(e)

    # Ollama (optional)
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
