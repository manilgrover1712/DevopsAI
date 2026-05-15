from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func
from app.db.session import get_db
from app.models.user import User
from app.models.incident import Incident, IncidentStatus
from app.models.log import LogEntry
from app.schemas.dashboard import DashboardSummary
from app.schemas.incident import IncidentResponse
from app.core.deps import get_current_user

router = APIRouter(prefix="/dashboard", tags=["Dashboard"])


@router.get("/summary", response_model=DashboardSummary)
async def get_dashboard_summary(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    # Total incidents
    total_result = await db.execute(
        select(func.count(Incident.id)).where(Incident.user_id == current_user.id)
    )
    total_incidents = total_result.scalar() or 0

    # Open incidents
    open_result = await db.execute(
        select(func.count(Incident.id)).where(
            Incident.user_id == current_user.id,
            Incident.status != IncidentStatus.RESOLVED,
        )
    )
    open_incidents = open_result.scalar() or 0

    # Resolved incidents
    resolved_incidents = total_incidents - open_incidents

    # Total logs analyzed
    logs_result = await db.execute(
        select(func.count(LogEntry.id)).where(
            LogEntry.user_id == current_user.id,
            LogEntry.ai_analysis.isnot(None),
        )
    )
    total_logs_analyzed = logs_result.scalar() or 0

    # Recent incidents
    recent_result = await db.execute(
        select(Incident)
        .where(Incident.user_id == current_user.id)
        .order_by(Incident.created_at.desc())
        .limit(5)
    )
    recent_incidents = recent_result.scalars().all()

    return DashboardSummary(
        total_incidents=total_incidents,
        open_incidents=open_incidents,
        resolved_incidents=resolved_incidents,
        total_logs_analyzed=total_logs_analyzed,
        recent_incidents=recent_incidents,
    )
