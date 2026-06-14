from fastapi import APIRouter, Depends, HTTPException, Query, Response, status as http_status
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, or_
from sqlalchemy.orm import aliased
from typing import List, Optional
from datetime import datetime, timedelta, timezone
from collections import defaultdict
from app.db.session import get_db
from app.models.user import User, UserRole
from app.models.incident import Incident, IncidentStatus, IncidentSeverity
from app.models.incident_comment import IncidentComment
from app.schemas.incident import (
    IncidentCreate,
    IncidentUpdate,
    IncidentResponse,
    AssignRequest,
    CommentCreate,
    CommentResponse,
)
from app.core.deps import get_current_user, require_feature, require_role
from app.services.ai_service import generate_incident_rca

router = APIRouter(prefix="/incidents", tags=["Incidents"])


# ─── Helpers ──────────────────────────────────────────────────────────────────

def _can_access(incident: Incident, user: User) -> bool:
    """True if the user may read/write this incident."""
    if user.role == UserRole.ADMIN:
        return True
    return incident.user_id == user.id or incident.assigned_to == user.id


async def _enrich(db: AsyncSession, incidents: list[Incident]) -> list[IncidentResponse]:
    """Attach creator/assignee usernames to a list of incidents."""
    if not incidents:
        return []

    # Collect all user ids we need to look up
    user_ids: set[int] = set()
    for inc in incidents:
        if inc.user_id:
            user_ids.add(inc.user_id)
        if inc.assigned_to:
            user_ids.add(inc.assigned_to)

    user_map: dict[int, User] = {}
    if user_ids:
        result = await db.execute(select(User).where(User.id.in_(user_ids)))
        for u in result.scalars().all():
            user_map[u.id] = u

    out: list[IncidentResponse] = []
    for inc in incidents:
        creator = user_map.get(inc.user_id) if inc.user_id else None
        assignee = user_map.get(inc.assigned_to) if inc.assigned_to else None
        resp = IncidentResponse(
            id=inc.id,
            title=inc.title,
            description=inc.description,
            severity=inc.severity,
            status=inc.status,
            assigned_to=inc.assigned_to,
            ai_summary=inc.ai_summary,
            created_at=inc.created_at,
            updated_at=inc.updated_at,
            resolved_at=inc.resolved_at,
            creator_username=creator.username if creator else None,
            creator_email=creator.email if creator else None,
            assigned_to_username=assignee.username if assignee else None,
        )
        out.append(resp)
    return out


async def _enrich_one(db: AsyncSession, incident: Incident) -> IncidentResponse:
    results = await _enrich(db, [incident])
    return results[0]


async def _enrich_comments(db: AsyncSession, comments: list[IncidentComment]) -> list[CommentResponse]:
    user_ids = {c.user_id for c in comments if c.user_id}
    user_map: dict[int, User] = {}
    if user_ids:
        result = await db.execute(select(User).where(User.id.in_(user_ids)))
        for u in result.scalars().all():
            user_map[u.id] = u
    out = []
    for c in comments:
        author = user_map.get(c.user_id) if c.user_id else None
        out.append(CommentResponse(
            id=c.id,
            incident_id=c.incident_id,
            user_id=c.user_id,
            content=c.content,
            comment_type=c.comment_type,
            created_at=c.created_at,
            author_username=author.username if author else None,
        ))
    return out


# ─── Routes ───────────────────────────────────────────────────────────────────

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
    return await _enrich_one(db, incident)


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
    query = select(Incident).order_by(Incident.created_at.desc())

    # Admins see everything; others see own + assigned
    if current_user.role != UserRole.ADMIN:
        query = query.where(
            or_(
                Incident.user_id == current_user.id,
                Incident.assigned_to == current_user.id,
            )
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
    incidents = result.scalars().all()
    return await _enrich(db, list(incidents))


@router.get("/{incident_id}", response_model=IncidentResponse)
async def get_incident(
    incident_id: int,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_feature("incidents")),
):
    result = await db.execute(select(Incident).where(Incident.id == incident_id))
    incident = result.scalar_one_or_none()
    if not incident or not _can_access(incident, current_user):
        raise HTTPException(status_code=404, detail="Incident not found")
    return await _enrich_one(db, incident)


@router.patch("/{incident_id}", response_model=IncidentResponse)
async def update_incident(
    incident_id: int,
    update_data: IncidentUpdate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_feature("incidents")),
):
    result = await db.execute(select(Incident).where(Incident.id == incident_id))
    incident = result.scalar_one_or_none()
    if not incident or not _can_access(incident, current_user):
        raise HTTPException(status_code=404, detail="Incident not found")

    old_status = incident.status
    old_severity = incident.severity

    update_dict = update_data.model_dump(exclude_unset=True)
    for field, value in update_dict.items():
        setattr(incident, field, value)

    if update_data.status == IncidentStatus.RESOLVED and not incident.resolved_at:
        incident.resolved_at = datetime.now(timezone.utc)

    if "status" in update_dict and update_dict["status"] != old_status:
        db.add(IncidentComment(
            incident_id=incident_id,
            user_id=current_user.id,
            content=f"Status changed: {old_status.value} → {update_dict['status'].value}",
            comment_type="system",
        ))

    if "severity" in update_dict and update_dict["severity"] != old_severity:
        db.add(IncidentComment(
            incident_id=incident_id,
            user_id=current_user.id,
            content=f"Severity changed: {old_severity.value} → {update_dict['severity'].value}",
            comment_type="system",
        ))

    await db.commit()
    await db.refresh(incident)
    return await _enrich_one(db, incident)


@router.delete("/{incident_id}", status_code=http_status.HTTP_204_NO_CONTENT)
async def delete_incident(
    incident_id: int,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_feature("incidents")),
):
    result = await db.execute(select(Incident).where(Incident.id == incident_id))
    incident = result.scalar_one_or_none()
    if not incident or not _can_access(incident, current_user):
        raise HTTPException(status_code=404, detail="Incident not found")
    await db.delete(incident)
    await db.commit()
    return Response(status_code=http_status.HTTP_204_NO_CONTENT)


@router.post("/{incident_id}/assign", response_model=IncidentResponse)
async def assign_incident(
    incident_id: int,
    body: AssignRequest,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_role(UserRole.ADMIN)),
):
    result = await db.execute(select(Incident).where(Incident.id == incident_id))
    incident = result.scalar_one_or_none()
    if not incident:
        raise HTTPException(status_code=404, detail="Incident not found")

    if body.user_id is not None:
        # Validate target user exists
        user_result = await db.execute(select(User).where(User.id == body.user_id))
        assignee = user_result.scalar_one_or_none()
        if not assignee:
            raise HTTPException(status_code=404, detail="User not found")
        action_msg = f"Assigned to @{assignee.username} by @{current_user.username}"
    else:
        # Unassign
        old_assignee_id = incident.assigned_to
        if old_assignee_id:
            old_result = await db.execute(select(User).where(User.id == old_assignee_id))
            old_user = old_result.scalar_one_or_none()
            old_name = f"@{old_user.username}" if old_user else "unknown"
        else:
            old_name = "nobody"
        action_msg = f"Unassigned (was {old_name}) by @{current_user.username}"

    incident.assigned_to = body.user_id
    db.add(IncidentComment(
        incident_id=incident_id,
        user_id=current_user.id,
        content=action_msg,
        comment_type="system",
    ))
    await db.commit()
    await db.refresh(incident)
    return await _enrich_one(db, incident)


@router.get("/metrics")
async def get_incident_metrics(
    days: int = Query(30, ge=1, le=365),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_feature("incidents")),
):
    """Return MTTR, severity distribution, and daily resolved trend for the last N days."""
    cutoff = datetime.utcnow() - timedelta(days=days)

    query = select(Incident)
    if current_user.role != UserRole.ADMIN:
        query = query.where(
            or_(
                Incident.user_id == current_user.id,
                Incident.assigned_to == current_user.id,
            )
        )
    result = await db.execute(query)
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
    result = await db.execute(select(Incident).where(Incident.id == incident_id))
    incident = result.scalar_one_or_none()
    if not incident or not _can_access(incident, current_user):
        raise HTTPException(status_code=404, detail="Incident not found")

    rca = await generate_incident_rca(incident.title, incident.description or "", user_id=current_user.id, db=db)
    incident.ai_summary = rca
    await db.commit()
    await db.refresh(incident)
    return await _enrich_one(db, incident)


@router.get("/{incident_id}/comments", response_model=List[CommentResponse])
async def list_comments(
    incident_id: int,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    result = await db.execute(select(Incident).where(Incident.id == incident_id))
    incident = result.scalar_one_or_none()
    if not incident or not _can_access(incident, current_user):
        raise HTTPException(status_code=404, detail="Incident not found")

    comments_result = await db.execute(
        select(IncidentComment)
        .where(IncidentComment.incident_id == incident_id)
        .order_by(IncidentComment.created_at.asc())
    )
    comments = comments_result.scalars().all()
    return await _enrich_comments(db, list(comments))


@router.post("/{incident_id}/comments", response_model=CommentResponse, status_code=201)
async def create_comment(
    incident_id: int,
    comment_data: CommentCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    result = await db.execute(select(Incident).where(Incident.id == incident_id))
    incident = result.scalar_one_or_none()
    if not incident or not _can_access(incident, current_user):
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
    enriched = await _enrich_comments(db, [comment])
    return enriched[0]
