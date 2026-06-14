from __future__ import annotations

from typing import List

from fastapi import APIRouter, Depends, HTTPException, Query, Response, status as http_status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.deps import get_current_user
from app.db.session import get_db
from app.models.endpoint_monitor import EndpointCheckResult, EndpointMonitor
from app.models.user import User
from app.schemas.endpoint_monitor import (
    CheckResultResponse,
    MonitorCreate,
    MonitorResponse,
    MonitorUpdate,
)
from app.services.endpoint_monitor_service import check_monitor

router = APIRouter(prefix="/monitors", tags=["Endpoint Monitors"])


@router.post("", response_model=MonitorResponse, status_code=201)
async def create_monitor(
    data: MonitorCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    monitor = EndpointMonitor(
        user_id=current_user.id,
        name=data.name,
        url=data.url,
        check_interval_seconds=data.check_interval_seconds,
        enabled=data.enabled,
        project_id=data.project_id,
    )
    db.add(monitor)
    await db.commit()
    await db.refresh(monitor)
    return monitor


@router.get("", response_model=List[MonitorResponse])
async def list_monitors(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    result = await db.execute(
        select(EndpointMonitor)
        .where(EndpointMonitor.user_id == current_user.id)
        .order_by(EndpointMonitor.created_at.desc())
    )
    return result.scalars().all()


@router.patch("/{monitor_id}", response_model=MonitorResponse)
async def update_monitor(
    monitor_id: int,
    data: MonitorUpdate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    monitor = await _get_owned(db, monitor_id, current_user.id)
    for field, value in data.model_dump(exclude_unset=True).items():
        setattr(monitor, field, value)
    await db.commit()
    await db.refresh(monitor)
    return monitor


@router.delete("/{monitor_id}", status_code=http_status.HTTP_204_NO_CONTENT)
async def delete_monitor(
    monitor_id: int,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    monitor = await _get_owned(db, monitor_id, current_user.id)
    await db.delete(monitor)
    await db.commit()
    return Response(status_code=http_status.HTTP_204_NO_CONTENT)


@router.post("/{monitor_id}/check", response_model=CheckResultResponse)
async def trigger_check(
    monitor_id: int,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Immediately run a health check for this monitor."""
    monitor = await _get_owned(db, monitor_id, current_user.id)
    check = await check_monitor(db, monitor)
    return check


@router.get("/{monitor_id}/history", response_model=List[CheckResultResponse])
async def check_history(
    monitor_id: int,
    limit: int = Query(50, ge=1, le=200),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    await _get_owned(db, monitor_id, current_user.id)
    result = await db.execute(
        select(EndpointCheckResult)
        .where(EndpointCheckResult.monitor_id == monitor_id)
        .order_by(EndpointCheckResult.checked_at.desc())
        .limit(limit)
    )
    return result.scalars().all()


async def _get_owned(db: AsyncSession, monitor_id: int, user_id: int) -> EndpointMonitor:
    result = await db.execute(
        select(EndpointMonitor).where(
            EndpointMonitor.id == monitor_id,
            EndpointMonitor.user_id == user_id,
        )
    )
    monitor = result.scalar_one_or_none()
    if not monitor:
        raise HTTPException(status_code=404, detail="Monitor not found")
    return monitor
