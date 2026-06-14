from __future__ import annotations

import asyncio

from app.celery_app import celery_app
from app.services.endpoint_monitor_service import run_all_checks as _run_all_checks
from app.services.cost_service import scan_aws_costs
from app.services.cost_report_sync import sync_user_profile_findings
from app.services.ai_service import analyze_logs
from app.models.cost_report import CostReport
from app.db.session import AsyncSessionLocal
from sqlalchemy import select
from app.models.log import LogEntry


async def _save_cost_findings(user_id: int, scan_id: str, findings: list, aws_profile: str = "unknown") -> dict:
    from app.services.cost_service import CostFinding

    filtered = [f for f in findings if isinstance(f, CostFinding)]
    async with AsyncSessionLocal() as db:
        changed, _ = await sync_user_profile_findings(
            db,
            user_id=user_id,
            aws_profile=aws_profile,
            scan_id=scan_id,
            findings=filtered,
        )
        all_result = await db.execute(select(CostReport).where(CostReport.user_id == user_id))
        all_reports = list(all_result.scalars().all())
        from app.services.cost_service import summarize_reports_by_profile

        full_summary = summarize_reports_by_profile(all_reports)
        return {
            "changed": changed,
            "findings_count": len(filtered),
            "summary": full_summary,
        }


async def _analyze_log_async(log_id: int, user_id: int) -> dict:
    from app.services.vector_service import index_document

    async with AsyncSessionLocal() as db:
        result = await db.execute(
            select(LogEntry).where(LogEntry.id == log_id, LogEntry.user_id == user_id)
        )
        log_entry = result.scalar_one_or_none()
        if not log_entry:
            return {"status": "error", "detail": "Log not found"}

        analysis = await analyze_logs(log_entry.raw_log)
        log_entry.ai_analysis = analysis
        await db.commit()

        index_document(
            user_id,
            f"log-{log_id}",
            f"Log analysis (id={log_id}):\n{analysis}\n\nRaw excerpt:\n{log_entry.raw_log[:2000]}",
            {"source": "log", "log_id": log_id},
        )
        return {"status": "completed", "log_id": log_id}


@celery_app.task(name="opspilot.endpoint_checks")
def run_endpoint_checks_task() -> dict:
    return asyncio.run(_run_all_checks())


@celery_app.task(name="opspilot.analyze_log")
def analyze_log_task(log_id: int, user_id: int) -> dict:
    return asyncio.run(_analyze_log_async(log_id, user_id))


@celery_app.task(name="opspilot.cost_scan")
def run_cost_scan_task(
    user_id: int,
    profile_name: str | None = None,
    aws_access_key_id: str | None = None,
    aws_secret_access_key: str | None = None,
    aws_session_token: str | None = None,
    region: str = "us-east-1",
    aws_profile_label: str = "unknown",
) -> dict:
    scan_id, findings, err = scan_aws_costs(
        profile_name=profile_name,
        aws_access_key_id=aws_access_key_id,
        aws_secret_access_key=aws_secret_access_key,
        aws_session_token=aws_session_token,
        region=region,
    )
    if err:
        return {"status": "error", "scan_id": scan_id, "detail": err}

    save_meta = asyncio.run(_save_cost_findings(user_id, scan_id, findings, aws_profile_label))
    from app.schemas.cost import CostSummary

    summary_model = CostSummary(**save_meta["summary"])
    changed = save_meta["changed"]
    return {
        "status": "completed" if changed else "unchanged",
        "scan_id": scan_id,
        "findings_count": save_meta["findings_count"],
        "summary": summary_model.model_dump(mode="json"),
        "unchanged": not changed,
    }
