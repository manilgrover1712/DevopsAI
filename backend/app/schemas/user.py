from pydantic import BaseModel, EmailStr, Field, field_validator
from datetime import datetime
from typing import List, Optional
from app.models.user import UserRole


class AdminUserCreate(BaseModel):
    email: EmailStr
    username: str = Field(min_length=2, max_length=64)
    password: str = Field(min_length=8, max_length=128)
    full_name: Optional[str] = None
    role: UserRole = UserRole.VIEWER
    permissions: List[str] = []


class AdminUserUpdate(BaseModel):
    role: Optional[UserRole] = None
    permissions: Optional[List[str]] = None
    password: Optional[str] = Field(default=None, min_length=8, max_length=128)


class ChangePasswordRequest(BaseModel):
    current_password: str
    new_password: str = Field(min_length=8, max_length=128)


class UserLogin(BaseModel):
    email: str
    password: str


class UserResponse(BaseModel):
    id: int
    email: str
    username: str
    full_name: Optional[str]
    role: UserRole
    permissions: List[str] = []
    created_at: datetime

    model_config = {"from_attributes": True}

    @field_validator("permissions", mode="before")
    @classmethod
    def coerce_null_permissions(cls, v):
        """SQLAlchemy returns NULL for rows created before this column was added."""
        return v if v is not None else []


class Token(BaseModel):
    access_token: str
    token_type: str = "bearer"


class TokenPayload(BaseModel):
    sub: int
    role: str
    exp: datetime
