import asyncio

from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func
from app.db.session import get_db
from app.models.user import User
from app.models.incident import Incident, IncidentStatus
from app.models.log import LogEntry
from app.models.cost_report import CostReport
from app.schemas.dashboard import DashboardSummary
from app.schemas.incident import IncidentResponse
from app.core.deps import get_current_user
from app.services.k8s_service import get_k8s_dashboard_summary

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

    cost_reports_result = await db.execute(
        select(CostReport).where(CostReport.user_id == current_user.id)
    )
    cost_reports = cost_reports_result.scalars().all()
    from app.services.cost_service import summarize_reports_by_profile

    cost_agg = summarize_reports_by_profile(cost_reports)

    try:
        k8s_summary = await asyncio.wait_for(
            asyncio.to_thread(get_k8s_dashboard_summary),
            timeout=8.0,
        )
    except Exception:
        k8s_summary = None

    return DashboardSummary(
        total_incidents=total_incidents,
        open_incidents=open_incidents,
        resolved_incidents=resolved_incidents,
        total_logs_analyzed=total_logs_analyzed,
        cost_findings=cost_agg["total_findings"],
        potential_monthly_savings=cost_agg["total_potential_savings"],
        cost_by_profile=cost_agg["by_profile"],
        kubernetes=k8s_summary,
        recent_incidents=recent_incidents,
    )
