from __future__ import annotations

from datetime import datetime, timezone
from typing import Any, Dict, Optional

from sqlalchemy import select

from app.db.session import async_session as AsyncSessionLocal
from app.models.incident import Incident, IncidentSeverity, IncidentStatus
from app.schemas.tools import ProposedAction
from app.services.k8s_service import (
    get_deployment_replicas,
    scale_deployment,
    restart_deployment,
    get_pod_logs,
    find_failing_pods,
)


def build_plan_md(action: ProposedAction) -> str:
    header = f"**Proposed action:** {action.title}\n\n{action.description}\n\n"
    ctx = f"- Cluster: `{action.cluster or 'current'}`\n- Namespace: `{action.namespace}`\n"

    if action.type == "k8s_scale_deployment":
        name = str(action.params.get("deployment_name"))
        replicas = int(action.params.get("replicas"))
        current = get_deployment_replicas(action.cluster, action.namespace, name)
        current_md = f"- Current replicas: `{current}`\n" if current is not None else "- Current replicas: `unknown`\n"
        return header + ctx + f"- Deployment: `{name}`\n" + current_md + f"- Target replicas: `{replicas}`\n\nConfirm to execute."

    if action.type == "k8s_restart_deployment":
        name = str(action.params.get("deployment_name"))
        return header + ctx + f"- Deployment: `{name}`\n\nConfirm to execute."

    if action.type == "k8s_get_pod_logs":
        pod = str(action.params.get("pod_name"))
        tail = int(action.params.get("tail_lines", 200))
        return header + ctx + f"- Pod: `{pod}`\n- Tail lines: `{tail}`\n\nConfirm to fetch logs."

    if action.type == "k8s_list_unhealthy_pods":
        return header + ctx + "\nConfirm to run the scan."

    if action.type == "incident_create":
        title = str(action.params.get("incident_title", ""))
        return header + f"- Title: `{title}`\n- Severity: `medium`\n- Status: `open`\n\nConfirm to create."

    if action.type == "incident_list":
        severity = action.params.get("severity")
        status = action.params.get("status")
        filter_parts = []
        if severity:
            filter_parts.append(f"severity: `{severity}`")
        if status:
            filter_parts.append(f"status: `{status}`")
        filter_desc = ", ".join(filter_parts) if filter_parts else "all"
        return header + f"- Filter: {filter_desc}\n\nConfirm to list incidents."

    if action.type == "incident_resolve":
        title = str(action.params.get("incident_title", ""))
        return header + f"- Matching title: `{title}`\n\nConfirm to resolve."

    return header + ctx + "\nConfirm to execute."


async def execute_action(action: ProposedAction, actor_id: Optional[int] = None) -> str:
    if action.type == "k8s_scale_deployment":
        name = str(action.params.get("deployment_name"))
        replicas = int(action.params.get("replicas"))
        before = get_deployment_replicas(action.cluster, action.namespace, name)
        scale_deployment(action.cluster, action.namespace, name, replicas)
        after = get_deployment_replicas(action.cluster, action.namespace, name)
        return (
            f"Scaled deployment `{name}` in namespace `{action.namespace}`.\n\n"
            f"- Previous replicas: `{before if before is not None else 'unknown'}`\n"
            f"- New replicas: `{after if after is not None else replicas}`"
        )

    if action.type == "k8s_restart_deployment":
        name = str(action.params.get("deployment_name"))
        ts = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
        restart_deployment(action.cluster, action.namespace, name, ts)
        return (
            f"Triggered rollout restart for deployment `{name}` in namespace `{action.namespace}`.\n\n"
            f"- Set annotation `kubectl.kubernetes.io/restartedAt` to `{ts}`"
        )

    if action.type == "k8s_get_pod_logs":
        pod = str(action.params.get("pod_name"))
        tail = int(action.params.get("tail_lines", 200))
        data = get_pod_logs(action.cluster, action.namespace, pod, None, tail)
        snippet = data.logs or "No logs available."
        if len(snippet) > 8000:
            snippet = snippet[-8000:]
        return f"**Logs for `{pod}` (tail={tail})**\n\n```text\n{snippet}\n```"

    if action.type == "k8s_list_unhealthy_pods":
        pods = find_failing_pods(action.cluster, action.namespace)
        if not pods:
            return f"All pods healthy in namespace `{action.namespace}`."
        lines = [f"Unhealthy pods in `{action.namespace}`:"]
        for p in pods[:30]:
            lines.append(f"- `{p.name}` — `{p.status}` (restarts: {p.restarts}, ready: {p.ready})")
        if len(pods) > 30:
            lines.append(f"- ...and {len(pods) - 30} more")
        return "\n".join(lines)

    if action.type == "incident_create":
        return await _execute_incident_create(action, actor_id)

    if action.type == "incident_list":
        return await _execute_incident_list(action, actor_id)

    if action.type == "incident_resolve":
        return await _execute_incident_resolve(action, actor_id)

    return "Unsupported action."


async def _execute_incident_create(action: ProposedAction, actor_id: Optional[int]) -> str:
    title = str(action.params.get("incident_title", "")).strip()
    if not title:
        return "Cannot create incident: title is empty."

    async with AsyncSessionLocal() as db:
        incident = Incident(
            title=title,
            severity=IncidentSeverity.MEDIUM,
            status=IncidentStatus.OPEN,
            user_id=actor_id,
        )
        db.add(incident)
        await db.commit()
        await db.refresh(incident)
        return f"Created incident #{incident.id}: '{incident.title}'"


async def _execute_incident_list(action: ProposedAction, actor_id: Optional[int]) -> str:
    severity_filter: Optional[str] = action.params.get("severity")
    status_filter: Optional[str] = action.params.get("status")

    async with AsyncSessionLocal() as db:
        stmt = select(Incident)
        if actor_id is not None:
            stmt = stmt.where(Incident.user_id == actor_id)
        if severity_filter:
            try:
                sev_enum = IncidentSeverity(severity_filter.lower())
                stmt = stmt.where(Incident.severity == sev_enum)
            except ValueError:
                pass
        if status_filter:
            try:
                stat_enum = IncidentStatus(status_filter.lower())
                stmt = stmt.where(Incident.status == stat_enum)
            except ValueError:
                pass
        stmt = stmt.order_by(Incident.created_at.desc()).limit(50)
        result = await db.execute(stmt)
        incidents = result.scalars().all()

        if not incidents:
            return "No incidents found matching the given filters."

        filter_parts = []
        if severity_filter:
            filter_parts.append(severity_filter)
        if status_filter:
            filter_parts.append(status_filter)
        label = " ".join(filter_parts) if filter_parts else "all"

        lines = [f"Found {len(incidents)} {label} incident(s):"]
        for inc in incidents:
            lines.append(f"- #{inc.id} ({inc.severity.value}/{inc.status.value}): {inc.title}")
        return "\n".join(lines)


async def _execute_incident_resolve(action: ProposedAction, actor_id: Optional[int]) -> str:
    title_query = str(action.params.get("incident_title", "")).strip()
    if not title_query:
        return "Cannot resolve incident: no title provided."

    # Escape LIKE special chars so user input is treated as a literal substring
    escaped_query = title_query.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")
    async with AsyncSessionLocal() as db:
        stmt = select(Incident).where(
            Incident.title.ilike(f"%{escaped_query}%", escape="\\"),
            Incident.status != IncidentStatus.RESOLVED,
        )
        if actor_id is not None:
            stmt = stmt.where(Incident.user_id == actor_id)
        stmt = stmt.order_by(Incident.created_at.desc()).limit(1)
        result = await db.execute(stmt)
        incident = result.scalar_one_or_none()

        if incident is None:
            return f"No open incident found matching '{title_query}'."

        incident.status = IncidentStatus.RESOLVED
        incident.resolved_at = datetime.now(timezone.utc)
        await db.commit()
        await db.refresh(incident)
        return f"Resolved incident #{incident.id}: '{incident.title}'"
