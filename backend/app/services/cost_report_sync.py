"""Idempotent persistence of cost scan findings per user + AWS profile."""

from __future__ import annotations

from typing import List, Tuple

from sqlalchemy import delete, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.cost_report import CostReport
from app.services.cost_service import CostFinding


def _finding_tuple(f: CostFinding) -> tuple:
    return (
        (f.service or "").strip(),
        (f.resource_id or "").strip(),
        (f.finding_type or "").strip(),
        (f.region or "").strip(),
        round(float(f.estimated_monthly_cost or 0), 4),
        round(float(f.savings_estimate or 0), 4),
        (f.resource_type or "").strip(),
        (f.optimization_recommendation or "").strip(),
    )


def _report_tuple(r: CostReport) -> tuple:
    return (
        (r.service or "").strip(),
        (r.resource_id or "").strip(),
        (r.finding_type or "").strip(),
        (r.region or "").strip(),
        round(float(r.estimated_monthly_cost or 0), 4),
        round(float(r.savings_estimate or 0), 4),
        (r.resource_type or "").strip(),
        (r.optimization_recommendation or "").strip(),
    )


def findings_match_existing(findings: List[CostFinding], existing_rows: List[CostReport]) -> bool:
    if len(findings) != len(existing_rows):
        return False
    new_set = frozenset(_finding_tuple(f) for f in findings)
    old_set = frozenset(_report_tuple(r) for r in existing_rows)
    return new_set == old_set


async def sync_user_profile_findings(
    db: AsyncSession,
    *,
    user_id: int,
    aws_profile: str,
    scan_id: str,
    findings: List[CostFinding],
) -> Tuple[bool, List[CostReport]]:
    """
    Replace cost_reports for this user + aws_profile with the latest scan.
    Returns (changed, rows_to_return) where rows are refreshed OR existing if unchanged.
    """
    prof = aws_profile or "unknown"
    result = await db.execute(
        select(CostReport).where(CostReport.user_id == user_id, CostReport.aws_profile == prof)
    )
    existing = list(result.scalars().all())

    if findings_match_existing(findings, existing):
        return False, existing

    if existing:
        await db.execute(delete(CostReport).where(CostReport.user_id == user_id, CostReport.aws_profile == prof))

    new_rows: List[CostReport] = []
    for f in findings:
        row = CostReport(
            user_id=user_id,
            scan_id=scan_id,
            aws_profile=prof,
            service=f.service,
            resource_id=f.resource_id,
            resource_type=f.resource_type,
            region=f.region,
            finding_type=f.finding_type,
            estimated_monthly_cost=f.estimated_monthly_cost,
            optimization_recommendation=f.optimization_recommendation,
            savings_estimate=f.savings_estimate,
        )
        db.add(row)
        new_rows.append(row)

    await db.commit()
    for row in new_rows:
        await db.refresh(row)
    return True, new_rows
