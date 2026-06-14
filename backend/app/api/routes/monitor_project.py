from __future__ import annotations

from typing import List

from fastapi import APIRouter, Depends, HTTPException, Response, status as http_status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.deps import get_current_user
from app.db.session import get_db
from app.models.endpoint_monitor import EndpointMonitor
from app.models.monitor_project import MonitorProject
from app.models.user import User
from app.schemas.endpoint_monitor import MonitorResponse, ProjectCreate, ProjectResponse, ProjectUpdate

router = APIRouter(prefix="/monitor-projects", tags=["Monitor Projects"])


@router.post("", response_model=ProjectResponse, status_code=201)
async def create_project(
    data: ProjectCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    project = MonitorProject(
        user_id=current_user.id,
        name=data.name,
        description=data.description,
    )
    db.add(project)
    await db.commit()
    await db.refresh(project)
    return await _with_monitors(db, project)


@router.get("", response_model=List[ProjectResponse])
async def list_projects(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    result = await db.execute(
        select(MonitorProject)
        .where(MonitorProject.user_id == current_user.id)
        .order_by(MonitorProject.created_at.desc())
    )
    projects = result.scalars().all()
    return [await _with_monitors(db, p) for p in projects]


@router.patch("/{project_id}", response_model=ProjectResponse)
async def update_project(
    project_id: int,
    data: ProjectUpdate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    project = await _get_owned(db, project_id, current_user.id)
    for field, value in data.model_dump(exclude_unset=True).items():
        setattr(project, field, value)
    await db.commit()
    await db.refresh(project)
    return await _with_monitors(db, project)


@router.delete("/{project_id}", status_code=http_status.HTTP_204_NO_CONTENT)
async def delete_project(
    project_id: int,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    project = await _get_owned(db, project_id, current_user.id)
    # Detach monitors from the project before deletion
    monitors_result = await db.execute(
        select(EndpointMonitor).where(EndpointMonitor.project_id == project_id)
    )
    for monitor in monitors_result.scalars().all():
        monitor.project_id = None
    await db.delete(project)
    await db.commit()
    return Response(status_code=http_status.HTTP_204_NO_CONTENT)


# ── helpers ───────────────────────────────────────────────────────────────────

async def _get_owned(db: AsyncSession, project_id: int, user_id: int) -> MonitorProject:
    result = await db.execute(
        select(MonitorProject).where(
            MonitorProject.id == project_id,
            MonitorProject.user_id == user_id,
        )
    )
    project = result.scalar_one_or_none()
    if not project:
        raise HTTPException(status_code=404, detail="Project not found")
    return project


async def _with_monitors(db: AsyncSession, project: MonitorProject) -> ProjectResponse:
    result = await db.execute(
        select(EndpointMonitor)
        .where(EndpointMonitor.project_id == project.id)
        .order_by(EndpointMonitor.created_at.asc())
    )
    monitors = result.scalars().all()
    return ProjectResponse(
        id=project.id,
        user_id=project.user_id,
        name=project.name,
        description=project.description,
        created_at=project.created_at,
        monitors=[MonitorResponse.model_validate(m) for m in monitors],
    )
