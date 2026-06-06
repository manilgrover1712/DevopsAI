from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from typing import List
from datetime import datetime, timezone
from app.db.session import get_db
from app.models.user import User
from app.models.incident import Incident, IncidentStatus, IncidentSeverity
from app.schemas.incident import IncidentCreate, IncidentUpdate, IncidentResponse
from app.core.deps import get_current_user
from app.services.ai_service import generate_incident_rca

router = APIRouter(prefix="/incidents", tags=["Incidents"])


@router.post("", response_model=IncidentResponse, status_code=201)
async def create_incident(
    incident_data: IncidentCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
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
    current_user: User = Depends(get_current_user),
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
    current_user: User = Depends(get_current_user),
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
    current_user: User = Depends(get_current_user),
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


@router.post("/{incident_id}/rca", response_model=IncidentResponse)
async def generate_rca(
    incident_id: int,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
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

    rca = await generate_incident_rca(incident.title, incident.description or "", user_id=current_user.id, db=db)
    incident.ai_summary = rca
    await db.commit()
    await db.refresh(incident)
    return incident
