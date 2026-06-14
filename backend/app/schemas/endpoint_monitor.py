from __future__ import annotations
from datetime import datetime
from typing import Optional
from pydantic import BaseModel, HttpUrl, field_validator


class MonitorCreate(BaseModel):
    name: str
    url: str
    check_interval_seconds: int = 300
    enabled: bool = True
    project_id: Optional[int] = None

    @field_validator("check_interval_seconds")
    @classmethod
    def interval_range(cls, v: int) -> int:
        if not (60 <= v <= 86400):
            raise ValueError("check_interval_seconds must be between 60 and 86400")
        return v


class MonitorUpdate(BaseModel):
    name: Optional[str] = None
    url: Optional[str] = None
    check_interval_seconds: Optional[int] = None
    enabled: Optional[bool] = None
    project_id: Optional[int] = None

    @field_validator("check_interval_seconds")
    @classmethod
    def interval_range(cls, v: Optional[int]) -> Optional[int]:
        if v is not None and not (60 <= v <= 86400):
            raise ValueError("check_interval_seconds must be between 60 and 86400")
        return v


class MonitorResponse(BaseModel):
    id: int
    user_id: int
    name: str
    url: str
    check_interval_seconds: int
    enabled: bool
    last_checked_at: Optional[datetime]
    last_status: str
    last_response_time_ms: Optional[int]
    last_cert_expiry_days: Optional[int]
    last_error: Optional[str]
    open_incident_id: Optional[int]
    project_id: Optional[int]
    created_at: datetime

    model_config = {"from_attributes": True}


# ── Project schemas ───────────────────────────────────────────────────────────

class ProjectCreate(BaseModel):
    name: str
    description: Optional[str] = None


class ProjectUpdate(BaseModel):
    name: Optional[str] = None
    description: Optional[str] = None


class ProjectResponse(BaseModel):
    id: int
    user_id: int
    name: str
    description: Optional[str]
    created_at: datetime
    monitors: list[MonitorResponse] = []

    model_config = {"from_attributes": True}


class CheckResultResponse(BaseModel):
    id: int
    monitor_id: int
    checked_at: datetime
    is_up: bool
    status_code: Optional[int]
    response_time_ms: Optional[int]
    cert_expiry_days: Optional[int]
    error: Optional[str]

    model_config = {"from_attributes": True}
