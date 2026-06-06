from fastapi import APIRouter, Depends, HTTPException, Query, Response, status as http_status
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from typing import List
from datetime import datetime, timedelta, timezone
from collections import defaultdict
from app.db.session import get_db
from app.models.user import User
from app.models.incident import Incident, IncidentStatus, IncidentSeverity
from app.schemas.incident import IncidentCreate, IncidentUpdate, IncidentResponse
from app.core.deps import get_current_user, require_feature
from app.services.ai_service import generate_incident_rca

router = APIRouter(prefix="/incidents", tags=["Incidents"])


@router.post("", response_model=IncidentResponse, status_code=201)
async def create_incident(
    incident_data: IncidentCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_feature("incidents")),
):
    incident = Incident(
        user_id=current_user.id,
        title=incident_data.title,
        description=incident_data.description,
        severity=incident_data.severity,
        assigned_to=incident_data.assigned_to,
    )
    db.add(incident)
    await db.commit()
    await db.refresh(incident)
    return incident


@router.get("", response_model=List[IncidentResponse])
async def list_incidents(
    status: IncidentStatus = None,
    severity: IncidentSeverity = None,
    q: str | None = Query(None, max_length=200),
    limit: int = Query(50, ge=1, le=200),
    offset: int = Query(0, ge=0),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_feature("incidents")),
):
    query = (
        select(Incident)
        .where(Incident.user_id == current_user.id)
        .order_by(Incident.created_at.desc())
    )
    if status:
        query = query.where(Incident.status == status)
    if severity:
        query = query.where(Incident.severity == severity)
    if q:
        like = f"%{q}%"
        query = query.where(
            (Incident.title.ilike(like)) | (Incident.description.ilike(like))
        )
    query = query.offset(offset).limit(limit)
    result = await db.execute(query)
    return result.scalars().all()


@router.get("/{incident_id}", response_model=IncidentResponse)
async def get_incident(
    incident_id: int,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_feature("incidents")),
):
    result = await db.execute(
        select(Incident).where(
            Incident.id == incident_id,
            Incident.user_id == current_user.id,
        )
    )
    incident = result.scalar_one_or_none()
    if not incident:
        raise HTTPException(status_code=404, detail="Incident not found")
    return incident


@router.patch("/{incident_id}", response_model=IncidentResponse)
async def update_incident(
    incident_id: int,
    update_data: IncidentUpdate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_feature("incidents")),
):
    result = await db.execute(
        select(Incident).where(
            Incident.id == incident_id,
            Incident.user_id == current_user.id,
        )
    )
    incident = result.scalar_one_or_none()
    if not incident:
        raise HTTPException(status_code=404, detail="Incident not found")

    update_dict = update_data.model_dump(exclude_unset=True)
    for field, value in update_dict.items():
        setattr(incident, field, value)

    # Auto-set resolved_at when status changes to resolved
    if update_data.status == IncidentStatus.RESOLVED and not incident.resolved_at:
        incident.resolved_at = datetime.now(timezone.utc)

    await db.commit()
    await db.refresh(incident)
    return incident


@router.delete("/{incident_id}", status_code=http_status.HTTP_204_NO_CONTENT)
async def delete_incident(
    incident_id: int,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_feature("incidents")),
):
    result = await db.execute(
        select(Incident).where(
            Incident.id == incident_id,
            Incident.user_id == current_user.id,
        )
    )
    incident = result.scalar_one_or_none()
    if not incident:
        raise HTTPException(status_code=404, detail="Incident not found")
    await db.delete(incident)
    await db.commit()
    return Response(status_code=http_status.HTTP_204_NO_CONTENT)


@router.get("/metrics")
async def get_incident_metrics(
    days: int = Query(30, ge=1, le=365),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_feature("incidents")),
):
    """Return MTTR, severity distribution, and daily resolved trend for the last N days."""
    # Use naive UTC cutoff so it is always comparable to DB datetimes regardless of
    # whether the driver returns tz-aware or tz-naive values.
    cutoff = datetime.utcnow() - timedelta(days=days)

    result = await db.execute(
        select(Incident).where(Incident.user_id == current_user.id)
    )
    incidents = result.scalars().all()

    # MTTR — mean time to resolve (hours), only for resolved incidents in window
    resolution_times: list[float] = []
    daily_resolved: dict[str, int] = defaultdict(int)

    for inc in incidents:
        if inc.status != IncidentStatus.RESOLVED or inc.resolved_at is None:
            continue
        # Strip tzinfo for a safe naive comparison
        resolved_naive = inc.resolved_at.replace(tzinfo=None)
        if resolved_naive < cutoff:
            continue
        if inc.created_at is not None:
            created_naive = inc.created_at.replace(tzinfo=None)
            delta_hours = (resolved_naive - created_naive).total_seconds() / 3600
            if delta_hours >= 0:
                resolution_times.append(delta_hours)
        daily_resolved[resolved_naive.date().isoformat()] += 1

    mttr_hours = (
        round(sum(resolution_times) / len(resolution_times), 2)
        if resolution_times
        else None
    )

    # Severity distribution across all user incidents
    severity_counts: dict[str, int] = defaultdict(int)
    for inc in incidents:
        severity_counts[inc.severity.value] += 1

    # Status distribution
    status_counts: dict[str, int] = defaultdict(int)
    for inc in incidents:
        status_counts[inc.status.value] += 1

    return {
        "period_days": days,
        "mttr_hours": mttr_hours,
        "severity_distribution": dict(severity_counts),
        "status_distribution": dict(status_counts),
        "daily_resolved": dict(sorted(daily_resolved.items())),
    }


@router.post("/{incident_id}/rca", response_model=IncidentResponse)
async def generate_rca(
    incident_id: int,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_feature("incidents")),
):
    result = await db.execute(
        select(Incident).where(
            Incident.id == incident_id,
            Incident.user_id == current_user.id,
        )
    )
    incident = result.scalar_one_or_none()
    if not incident:
        raise HTTPException(status_code=404, detail="Incident not found")

    rca = await generate_incident_rca(
        incident.title, incident.description or "", user_id=current_user.id
    )
    incident.ai_summary = rca
    await db.commit()
    await db.refresh(incident)
    return incident
