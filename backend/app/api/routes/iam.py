from __future__ import annotations

import asyncio
import time
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.routes.cost import _resolve_aws_creds
from app.core.deps import require_feature
from app.db.session import get_db
from app.models.user import User
from app.schemas.iam import (
    IamAnalyzeRequest,
    IamAnalyzeResponse,
    IamRoleFinding,
    UnusedServiceAccess,
)
from app.services.iam_service import _RoleFinding, analyze_iam_roles

router = APIRouter(prefix="/aws/iam", tags=["AWS IAM"])


def _to_response_findings(raw: list[_RoleFinding]) -> list[IamRoleFinding]:
    return [
        IamRoleFinding(
            role_name=f.role_name,
            role_arn=f.role_arn,
            role_last_used_days_ago=f.role_last_used_days_ago,
            severity=f.severity,
            unused_services=[
                UnusedServiceAccess(
                    service=s.service,
                    permission_scope=s.permission_scope,
                    last_accessed_days_ago=s.last_accessed_days_ago,
                    policy_name=s.policy_name,
                )
                for s in f.unused_services
            ],
        )
        for f in raw
    ]


@router.post("/analyze", response_model=IamAnalyzeResponse)
async def analyze_iam(
    request: IamAnalyzeRequest,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_feature("aws")),
):
    profile_name, key_id, secret, token, region, _ = await _resolve_aws_creds(
        db, current_user.id, request.profile_name, request.credential_id, request.region
    )

    if not profile_name and not key_id:
        raise HTTPException(
            status_code=400,
            detail="Provide profile_name or credential_id, or save AWS credentials first.",
        )

    t0 = time.perf_counter()
    findings_raw, total, err = await asyncio.to_thread(
        analyze_iam_roles,
        profile_name=profile_name,
        aws_access_key_id=key_id,
        aws_secret_access_key=secret,
        aws_session_token=token,
        region=region,
        unused_days=request.unused_days,
        max_roles=request.max_roles,
    )

    if err and not findings_raw:
        raise HTTPException(status_code=400, detail=err)

    findings = _to_response_findings(findings_raw)
    duration = round(time.perf_counter() - t0, 2)

    return IamAnalyzeResponse(
        findings=findings,
        total_roles_analyzed=total,
        scan_duration_seconds=duration,
        error=err,
    )
