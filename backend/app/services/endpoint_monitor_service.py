from __future__ import annotations

import asyncio
import logging
import socket
import ssl
import time
from datetime import datetime, timezone
from urllib.parse import urlparse

import httpx
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.session import AsyncSessionLocal
from app.models.endpoint_monitor import EndpointMonitor, EndpointCheckResult, MonitorStatus
from app.models.incident import Incident, IncidentSeverity, IncidentStatus

logger = logging.getLogger("opspilot.monitor")

# Response time above this threshold → DEGRADED
DEGRADED_THRESHOLD_MS = 3000


def _cert_expiry_days(hostname: str, port: int = 443) -> int | None:
    try:
        ctx = ssl.create_default_context()
        with ctx.wrap_socket(socket.socket(), server_hostname=hostname) as sock:
            sock.settimeout(10)
            sock.connect((hostname, port))
            cert = sock.getpeercert()
        not_after: str = cert["notAfter"]
        expiry_dt = datetime.strptime(not_after, "%b %d %H:%M:%S %Y %Z").replace(
            tzinfo=timezone.utc
        )
        return max(0, (expiry_dt - datetime.now(timezone.utc)).days)
    except Exception as exc:
        logger.debug("SSL cert check failed for %s: %s", hostname, exc)
        return None


async def _check_http(url: str, timeout: int = 15) -> dict:
    start = time.perf_counter()
    try:
        async with httpx.AsyncClient(
            follow_redirects=True, verify=False, timeout=timeout
        ) as client:
            resp = await client.get(url)
        elapsed_ms = int((time.perf_counter() - start) * 1000)
        return {
            "is_up": resp.status_code < 400,
            "status_code": resp.status_code,
            "response_time_ms": elapsed_ms,
            "error": None,
        }
    except Exception as exc:
        elapsed_ms = int((time.perf_counter() - start) * 1000)
        return {
            "is_up": False,
            "status_code": None,
            "response_time_ms": elapsed_ms,
            "error": str(exc)[:400],
        }


def _cert_severity(days: int) -> IncidentSeverity:
    if days <= 1:
        return IncidentSeverity.CRITICAL
    if days <= 7:
        return IncidentSeverity.HIGH
    return IncidentSeverity.MEDIUM


async def _ensure_incident(
    db: AsyncSession,
    monitor: EndpointMonitor,
    title: str,
    description: str,
    severity: IncidentSeverity,
) -> Incident:
    """Return existing open incident or create a new one."""
    if monitor.open_incident_id:
        result = await db.execute(
            select(Incident).where(
                Incident.id == monitor.open_incident_id,
                Incident.status != IncidentStatus.RESOLVED,
            )
        )
        existing = result.scalar_one_or_none()
        if existing:
            return existing

    incident = Incident(
        user_id=monitor.user_id,
        title=title,
        description=description,
        severity=severity,
        status=IncidentStatus.OPEN,
    )
    db.add(incident)
    await db.flush()
    monitor.open_incident_id = incident.id
    return incident


async def _resolve_open_incident(db: AsyncSession, monitor: EndpointMonitor) -> None:
    if not monitor.open_incident_id:
        return
    result = await db.execute(
        select(Incident).where(Incident.id == monitor.open_incident_id)
    )
    incident = result.scalar_one_or_none()
    if incident and incident.status != IncidentStatus.RESOLVED:
        incident.status = IncidentStatus.RESOLVED
        incident.resolved_at = datetime.now(timezone.utc)
    monitor.open_incident_id = None


async def check_monitor(db: AsyncSession, monitor: EndpointMonitor) -> EndpointCheckResult:
    """Run one full check for a monitor, update its state, manage incidents."""
    parsed = urlparse(monitor.url)
    hostname = parsed.hostname or ""
    port = parsed.port or (443 if parsed.scheme == "https" else 80)

    # Run HTTP check
    http_result = await _check_http(monitor.url)

    # SSL cert check only for https
    cert_days: int | None = None
    if parsed.scheme == "https":
        cert_days = await asyncio.get_running_loop().run_in_executor(
            None, _cert_expiry_days, hostname, port
        )

    # Determine status
    if not http_result["is_up"]:
        new_status = MonitorStatus.DOWN
    elif http_result["response_time_ms"] and http_result["response_time_ms"] > DEGRADED_THRESHOLD_MS:
        new_status = MonitorStatus.DEGRADED
    else:
        new_status = MonitorStatus.UP

    # Persist check result
    check = EndpointCheckResult(
        monitor_id=monitor.id,
        is_up=http_result["is_up"],
        status_code=http_result["status_code"],
        response_time_ms=http_result["response_time_ms"],
        cert_expiry_days=cert_days,
        error=http_result["error"],
    )
    db.add(check)

    # Update monitor snapshot
    monitor.last_checked_at = datetime.now(timezone.utc)
    monitor.last_status = new_status
    monitor.last_response_time_ms = http_result["response_time_ms"]
    monitor.last_cert_expiry_days = cert_days
    monitor.last_error = http_result["error"]

    # ── Incident logic ────────────────────────────────────────────────────────

    if new_status == MonitorStatus.DOWN:
        err = http_result.get("error") or f"HTTP {http_result.get('status_code')}"
        await _ensure_incident(
            db,
            monitor,
            title=f"Endpoint down: {monitor.name}",
            description=f"**{monitor.url}** is unreachable.\n\nError: {err}",
            severity=IncidentSeverity.CRITICAL,
        )
    elif new_status == MonitorStatus.DEGRADED:
        await _ensure_incident(
            db,
            monitor,
            title=f"Endpoint slow: {monitor.name}",
            description=(
                f"**{monitor.url}** responded in {http_result['response_time_ms']} ms "
                f"(threshold {DEGRADED_THRESHOLD_MS} ms)."
            ),
            severity=IncidentSeverity.MEDIUM,
        )
    else:
        # UP — resolve any open incident
        await _resolve_open_incident(db, monitor)

    # SSL cert expiry warnings (independent of uptime)
    if cert_days is not None and cert_days <= 30:
        sev = _cert_severity(cert_days)
        await _ensure_incident(
            db,
            monitor,
            title=f"SSL cert expiring soon: {monitor.name}",
            description=(
                f"SSL certificate for **{hostname}** expires in **{cert_days} day(s)**."
            ),
            severity=sev,
        )

    await db.commit()
    await db.refresh(check)
    return check


async def run_all_checks() -> dict:
    """Called from the Celery beat task — checks every enabled monitor."""
    async with AsyncSessionLocal() as db:
        result = await db.execute(
            select(EndpointMonitor).where(EndpointMonitor.enabled == True)  # noqa: E712
        )
        monitors = result.scalars().all()

        ok = 0
        down = 0
        errors = 0
        for monitor in monitors:
            try:
                check = await check_monitor(db, monitor)
                if check.is_up:
                    ok += 1
                else:
                    down += 1
            except Exception as exc:
                errors += 1
                logger.exception("Monitor check failed for id=%s: %s", monitor.id, exc)

        return {"checked": len(monitors), "up": ok, "down": down, "errors": errors}
