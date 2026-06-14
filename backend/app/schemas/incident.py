from pydantic import BaseModel, ConfigDict, Field
from datetime import datetime
from typing import Optional
from app.models.incident import IncidentSeverity, IncidentStatus


class IncidentCreate(BaseModel):
    title: str
    description: Optional[str] = None
    severity: IncidentSeverity = IncidentSeverity.MEDIUM
    assigned_to: Optional[int] = None


class IncidentUpdate(BaseModel):
    title: Optional[str] = None
    description: Optional[str] = None
    severity: Optional[IncidentSeverity] = None
    status: Optional[IncidentStatus] = None
    assigned_to: Optional[int] = None


class IncidentResponse(BaseModel):
    id: int
    title: str
    description: Optional[str]
    severity: IncidentSeverity
    status: IncidentStatus
    assigned_to: Optional[int]
    ai_summary: Optional[str]
    created_at: datetime
    updated_at: datetime
    resolved_at: Optional[datetime]
    creator_username: Optional[str] = None
    creator_email: Optional[str] = None
    assigned_to_username: Optional[str] = None

    model_config = ConfigDict(from_attributes=True)


class AssignRequest(BaseModel):
    user_id: Optional[int] = None


class CommentCreate(BaseModel):
    content: str = Field(..., min_length=1)


class CommentResponse(BaseModel):
    id: int
    incident_id: int
    user_id: Optional[int]
    content: str
    comment_type: str
    created_at: datetime
    author_username: Optional[str] = None

    model_config = ConfigDict(from_attributes=True)
