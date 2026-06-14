from typing import List

from fastapi import APIRouter, Depends, HTTPException, Response, status
from sqlalchemy import select, func, delete, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.deps import require_role
from app.core.security import hash_password
from app.db.session import get_db
from app.models.user import User, UserRole
from app.models.chat import ChatMessage
from app.models.aws_credential import AwsCredential
from app.models.cost_report import CostReport
from app.models.log import LogEntry
from app.models.incident import Incident
from app.schemas.user import AdminUserCreate, AdminUserUpdate, UserResponse, ChangePasswordRequest

router = APIRouter(prefix="/users", tags=["Users"])


@router.get("", response_model=List[UserResponse])
async def list_users(
    db: AsyncSession = Depends(get_db),
    _: User = Depends(require_role(UserRole.ADMIN)),
):
    result = await db.execute(select(User).order_by(User.created_at.asc()))
    return list(result.scalars().all())


@router.post("", response_model=UserResponse, status_code=status.HTTP_201_CREATED)
async def create_user(
    data: AdminUserCreate,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(require_role(UserRole.ADMIN)),
):
    email_norm = data.email.strip().lower()
    r = await db.execute(select(User).where(User.email == email_norm))
    if r.scalar_one_or_none():
        raise HTTPException(status_code=400, detail="Email already in use")

    r2 = await db.execute(select(User).where(User.username == data.username.strip()))
    if r2.scalar_one_or_none():
        raise HTTPException(status_code=400, detail="Username already taken")

    user = User(
        email=email_norm,
        username=data.username.strip(),
        hashed_password=hash_password(data.password),
        full_name=data.full_name.strip() if (data.full_name and data.full_name.strip()) else None,
        role=data.role,
        permissions=data.permissions or [],
    )
    db.add(user)
    await db.commit()
    await db.refresh(user)
    return user


@router.patch("/{user_id}", response_model=UserResponse)
async def update_user(
    user_id: int,
    data: AdminUserUpdate,
    db: AsyncSession = Depends(get_db),
    current_admin: User = Depends(require_role(UserRole.ADMIN)),
):
    result = await db.execute(select(User).where(User.id == user_id))
    user = result.scalar_one_or_none()
    if user is None:
        raise HTTPException(status_code=404, detail="User not found")

    if data.role is not None:
        if user_id == current_admin.id and data.role != current_admin.role:
            raise HTTPException(status_code=400, detail="You cannot change your own role")

        if user.role == UserRole.ADMIN and data.role != UserRole.ADMIN:
            admins_count = await db.scalar(select(func.count()).select_from(User).where(User.role == UserRole.ADMIN))
            if int(admins_count or 0) <= 1:
                raise HTTPException(status_code=400, detail="Cannot demote the last admin")

        user.role = data.role

    if data.permissions is not None:
        user.permissions = data.permissions

    if data.password is not None:
        user.hashed_password = hash_password(data.password)

    await db.commit()
    await db.refresh(user)
    return user


@router.delete("/{user_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_user(
    user_id: int,
    db: AsyncSession = Depends(get_db),
    current_admin: User = Depends(require_role(UserRole.ADMIN)),
):
    if user_id == current_admin.id:
        raise HTTPException(status_code=400, detail="You cannot delete your own account")

    result = await db.execute(select(User).where(User.id == user_id))
    user = result.scalar_one_or_none()
    if user is None:
        raise HTTPException(status_code=404, detail="User not found")

    if user.role == UserRole.ADMIN:
        admins_count = await db.scalar(select(func.count()).select_from(User).where(User.role == UserRole.ADMIN))
        if int(admins_count or 0) <= 1:
            raise HTTPException(status_code=400, detail="Cannot delete the last admin")

    # Remove / detach user-owned data to satisfy FK constraints.
    await db.execute(update(LogEntry).where(LogEntry.user_id == user_id).values(user_id=None))
    await db.execute(update(Incident).where(Incident.user_id == user_id).values(user_id=None))
    await db.execute(update(Incident).where(Incident.assigned_to == user_id).values(assigned_to=None))

    await db.execute(delete(ChatMessage).where(ChatMessage.user_id == user_id))
    await db.execute(delete(AwsCredential).where(AwsCredential.user_id == user_id))
    await db.execute(delete(CostReport).where(CostReport.user_id == user_id))

    await db.delete(user)
    await db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
