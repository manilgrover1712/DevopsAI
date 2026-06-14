import asyncio
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import delete, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.deps import get_current_user, require_role, require_feature
from app.core.crypto import decrypt_secret
from app.db.session import get_db
from app.models.aws_credential import AwsCredential
from app.models.cost_report import CostReport
from app.models.user import User, UserRole
from app.schemas.cost import (
    CostReportResponse,
    CostReportsResetResponse,
    CostScanRequest,
    CostScanResponse,
    CostSummary,
)
from app.services.cost_report_sync import sync_user_profile_findings
from app.services.cost_service import scan_aws_costs, summarize_reports_by_profile
from app.tasks.celery_tasks import run_cost_scan_task

router = APIRouter(prefix="/aws/cost", tags=["AWS Cost"])


async def _resolve_aws_creds(
    db: AsyncSession,
    user_id: int,
    profile_name: Optional[str],
    credential_id: Optional[int],
    region: str,
) -> tuple[Optional[str], Optional[str], Optional[str], Optional[str], str, str]:
    if credential_id:
        result = await db.execute(
            select(AwsCredential).where(
                AwsCredential.id == credential_id,
                AwsCredential.user_id == user_id,
            )
        )
        cred = result.scalar_one_or_none()
        if not cred:
            raise HTTPException(status_code=404, detail="Credential not found")
        try:
            secret = decrypt_secret(cred.aws_secret_access_key)
            token = decrypt_secret(cred.aws_session_token) if cred.aws_session_token else None
        except ValueError as e:
            raise HTTPException(status_code=400, detail=str(e))
        return None, cred.aws_access_key_id, secret, token, cred.region or region, cred.profile_name

    if profile_name:
        return profile_name, None, None, None, region, profile_name

    return None, None, None, None, region, "unknown"


@router.post("/scan", response_model=CostScanResponse)
async def scan_costs(
    request: CostScanRequest,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_feature("cost")),
):
    profile_name, key_id, secret, token, region, aws_profile_label = await _resolve_aws_creds(
        db, current_user.id, request.profile_name, request.credential_id, request.region
    )

    if not profile_name and not key_id:
        raise HTTPException(
            status_code=400,
            detail="Provide profile_name or credential_id, or save AWS credentials first.",
        )

    if request.async_scan:
        task = run_cost_scan_task.delay(
            current_user.id,
            profile_name,
            key_id,
            secret,
            token,
            region,
            aws_profile_label,
        )
        return CostScanResponse(
            scan_id=task.id,
            status="queued",
            message="Cost scan queued. Poll GET /api/aws/cost/reports for results.",
        )

    scan_id, findings, err = await asyncio.to_thread(
        scan_aws_costs,
        profile_name=profile_name,
        aws_access_key_id=key_id,
        aws_secret_access_key=secret,
        aws_session_token=token,
        region=region,
    )
    if err:
        raise HTTPException(status_code=400, detail=err)

    changed, profile_reports = await sync_user_profile_findings(
        db,
        user_id=current_user.id,
        aws_profile=aws_profile_label,
        scan_id=scan_id,
        findings=findings,
    )

    all_result = await db.execute(select(CostReport).where(CostReport.user_id == current_user.id))
    all_reports = list(all_result.scalars().all())
    summary_data = summarize_reports_by_profile(all_reports)

    msg = None
    if not changed:
        msg = "No changes from the last scan for this AWS profile — stored findings were left as-is."

    return CostScanResponse(
        scan_id=scan_id,
        status="completed" if changed else "unchanged",
        findings_count=len(findings),
        summary=CostSummary(**summary_data),
        reports=[CostReportResponse.model_validate(r) for r in profile_reports],
        message=msg,
        unchanged=not changed,
    )


@router.delete("/reports", response_model=CostReportsResetResponse)
async def reset_cost_reports(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_role(UserRole.ADMIN)),
):
    """Remove all cost findings for the current user (all AWS profiles)."""
    res = await db.execute(delete(CostReport).where(CostReport.user_id == current_user.id))
    await db.commit()
    return CostReportsResetResponse(deleted=res.rowcount or 0)


@router.get("/reports", response_model=List[CostReportResponse])
async def list_cost_reports(
    limit: int = Query(50, ge=1, le=200),
    scan_id: Optional[str] = None,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_feature("cost")),
):
    query = select(CostReport).where(CostReport.user_id == current_user.id)
    if scan_id:
        query = query.where(CostReport.scan_id == scan_id)
    query = query.order_by(CostReport.created_at.desc()).limit(limit)
    result = await db.execute(query)
    return result.scalars().all()


@router.get("/summary", response_model=CostSummary)
async def get_cost_summary(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_feature("cost")),
):
    result = await db.execute(
        select(CostReport).where(CostReport.user_id == current_user.id)
    )
    reports = result.scalars().all()
    return CostSummary(**summarize_reports_by_profile(reports))
