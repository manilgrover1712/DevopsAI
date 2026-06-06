from fastapi import APIRouter, Depends, HTTPException, Query, Response, status as http_status
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from typing import List
from datetime import datetime, timedelta, timezone
from collections import defaultdict
from app.db.session import get_db
from app.models.user import User
from app.models.incident import Incident, IncidentStatus, IncidentSeverity
from app.models.incident_comment import IncidentComment
from app.schemas.incident import (
    IncidentCreate,
    IncidentUpdate,
    IncidentResponse,
    CommentCreate,
    CommentResponse,
)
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

    # Capture old values for activity logging before applying updates
    old_status = incident.status
    old_severity = incident.severity

    update_dict = update_data.model_dump(exclude_unset=True)
    for field, value in update_dict.items():
        setattr(incident, field, value)

    # Auto-set resolved_at when status changes to resolved
    if update_data.status == IncidentStatus.RESOLVED and not incident.resolved_at:
        incident.resolved_at = datetime.now(timezone.utc)

    # Auto-log system comments for status and severity changes
    if "status" in update_dict and update_dict["status"] != old_status:
        system_comment = IncidentComment(
            incident_id=incident_id,
            user_id=None,
            content=f"Status changed: {old_status.value if hasattr(old_status, 'value') else old_status} → {update_dict['status'].value if hasattr(update_dict['status'], 'value') else update_dict['status']}",
            comment_type="system",
        )
        db.add(system_comment)

    if "severity" in update_dict and update_dict["severity"] != old_severity:
        system_comment = IncidentComment(
            incident_id=incident_id,
            user_id=None,
            content=f"Severity changed: {old_severity.value if hasattr(old_severity, 'value') else old_severity} → {update_dict['severity'].value if hasattr(update_dict['severity'], 'value') else update_dict['severity']}",
            comment_type="system",
        )
        db.add(system_comment)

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
    cutoff = datetime.utcnow() - timedelta(days=days)

    result = await db.execute(
        select(Incident).where(Incident.user_id == current_user.id)
    )
    incidents = result.scalars().all()

    resolution_times: list[float] = []
    daily_resolved: dict[str, int] = defaultdict(int)

    for inc in incidents:
        if inc.status != IncidentStatus.RESOLVED or inc.resolved_at is None:
            continue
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

    severity_counts: dict[str, int] = defaultdict(int)
    for inc in incidents:
        severity_counts[inc.severity.value] += 1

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


@router.get("/{incident_id}/comments", response_model=List[CommentResponse])
async def list_comments(
    incident_id: int,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    # Verify incident ownership
    result = await db.execute(
        select(Incident).where(
            Incident.id == incident_id,
            Incident.user_id == current_user.id,
        )
    )
    if not result.scalar_one_or_none():
        raise HTTPException(status_code=404, detail="Incident not found")

    comments_result = await db.execute(
        select(IncidentComment)
        .where(IncidentComment.incident_id == incident_id)
        .order_by(IncidentComment.created_at.asc())
    )
    return comments_result.scalars().all()


@router.post("/{incident_id}/comments", response_model=CommentResponse, status_code=201)
async def create_comment(
    incident_id: int,
    comment_data: CommentCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    # Verify incident ownership
    result = await db.execute(
        select(Incident).where(
            Incident.id == incident_id,
            Incident.user_id == current_user.id,
        )
    )
    if not result.scalar_one_or_none():
        raise HTTPException(status_code=404, detail="Incident not found")

    comment = IncidentComment(
        incident_id=incident_id,
        user_id=current_user.id,
        content=comment_data.content,
        comment_type="user",
    )
    db.add(comment)
    await db.commit()
    await db.refresh(comment)
    return comment
