from __future__ import annotations

from typing import List, Optional

from pydantic import BaseModel, Field


class UnusedServiceAccess(BaseModel):
    service: str
    permission_scope: str
    last_accessed_days_ago: Optional[int] = None
    policy_name: str


class IamRoleFinding(BaseModel):
    role_name: str
    role_arn: str
    role_last_used_days_ago: Optional[int] = None
    severity: str
    unused_services: List[UnusedServiceAccess] = Field(default_factory=list)


class IamAnalyzeRequest(BaseModel):
    profile_name: Optional[str] = None
    credential_id: Optional[int] = None
    region: str = "us-east-1"
    unused_days: int = Field(default=90, ge=1, le=365)
    max_roles: int = Field(default=50, ge=1, le=200)


class IamAnalyzeResponse(BaseModel):
    findings: List[IamRoleFinding] = Field(default_factory=list)
    total_roles_analyzed: int = 0
    scan_duration_seconds: float = 0.0
    error: Optional[str] = None
