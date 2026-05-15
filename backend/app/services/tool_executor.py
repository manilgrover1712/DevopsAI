from __future__ import annotations

from datetime import datetime, timezone
from typing import Any, Dict, Optional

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

    return header + ctx + "\nConfirm to execute."


def execute_action(action: ProposedAction) -> str:
    if action.type == "k8s_scale_deployment":
        name = str(action.params.get("deployment_name"))
        replicas = int(action.params.get("replicas"))
        before = get_deployment_replicas(action.cluster, action.namespace, name)
        scale_deployment(action.cluster, action.namespace, name, replicas)
        after = get_deployment_replicas(action.cluster, action.namespace, name)
        return (
            f"✅ Scaled deployment `{name}` in namespace `{action.namespace}`.\n\n"
            f"- Previous replicas: `{before if before is not None else 'unknown'}`\n"
            f"- New replicas: `{after if after is not None else replicas}`"
        )

    if action.type == "k8s_restart_deployment":
        name = str(action.params.get("deployment_name"))
        ts = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
        restart_deployment(action.cluster, action.namespace, name, ts)
        return (
            f"✅ Triggered rollout restart for deployment `{name}` in namespace `{action.namespace}`.\n\n"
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
            return f"✅ All pods healthy in namespace `{action.namespace}`."
        lines = [f"⚠ Unhealthy pods in `{action.namespace}`:"]
        for p in pods[:30]:
            lines.append(f"- `{p.name}` — `{p.status}` (restarts: {p.restarts}, ready: {p.ready})")
        if len(pods) > 30:
            lines.append(f"- …and {len(pods) - 30} more")
        return "\n".join(lines)

    return "Unsupported action."

