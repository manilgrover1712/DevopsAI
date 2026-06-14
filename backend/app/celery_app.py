from celery import Celery
from app.config import get_settings

settings = get_settings()

celery_app = Celery(
    "opspilot",
    broker=settings.redis_url,
    backend=settings.redis_url,
)

celery_app.conf.update(
    task_serializer="json",
    accept_content=["json"],
    result_serializer="json",
    timezone="UTC",
    enable_utc=True,
    task_track_started=True,
    task_time_limit=30 * 60,
    imports=("app.tasks.celery_tasks",),
    beat_schedule={
        "endpoint-health-checks-every-5min": {
            "task": "opspilot.endpoint_checks",
            "schedule": 300.0,  # every 5 minutes
        },
    },
)
