from __future__ import annotations

import re
from typing import Optional, Dict, Any

from app.schemas.tools import ProposedAction


_RE_NS = re.compile(r"\b(namespace|ns)\s+([a-z0-9-]+)\b", re.IGNORECASE)
_RE_CLUSTER = re.compile(r"\b(cluster|context)\s+([^\s]+)\b", re.IGNORECASE)


def _extract_namespace(message: str) -> Optional[str]:
    m = _RE_NS.search(message)
    return m.group(2) if m else None


def _extract_cluster(message: str) -> Optional[str]:
    m = _RE_CLUSTER.search(message)
    return m.group(2) if m else None


def propose_action(message: str) -> Optional[ProposedAction]:
    msg = message.strip()
    if not msg:
        return None

    namespace = _extract_namespace(msg) or "default"
    cluster = _extract_cluster(msg)

    # Scale deployment
    m = re.search(r"\bscale\s+([a-z0-9-]+)\s+to\s+(\d+)\s+replicas?\b", msg, re.IGNORECASE)
    if m:
        name = m.group(1)
        replicas = int(m.group(2))
        return ProposedAction(
            type="k8s_scale_deployment",
            title="Scale Kubernetes Deployment",
            description=f"Scale deployment `{name}` to `{replicas}` replicas.",
            cluster=cluster,
            namespace=namespace,
            params={"deployment_name": name, "replicas": replicas},
        )

    # Restart deployment
    m = re.search(r"\b(restart|rollout\s+restart)\s+(deployment\s+)?([a-z0-9-]+)\b", msg, re.IGNORECASE)
    if m:
        name = m.group(3)
        return ProposedAction(
            type="k8s_restart_deployment",
            title="Restart Kubernetes Deployment",
            description=f"Trigger a rollout restart for deployment `{name}` (patches `kubectl.kubernetes.io/restartedAt`).",
            cluster=cluster,
            namespace=namespace,
            params={"deployment_name": name},
        )

    # Pod logs
    m = re.search(r"\b(get|show|fetch)\s+logs?\s+(for|from)\s+(pod\s+)?([a-z0-9-]+)\b", msg, re.IGNORECASE)
    if m:
        pod = m.group(4)
        return ProposedAction(
            type="k8s_get_pod_logs",
            title="Fetch Pod Logs",
            description=f"Fetch recent logs for pod `{pod}`.",
            cluster=cluster,
            namespace=namespace,
            params={"pod_name": pod, "tail_lines": 200},
        )

    # Unhealthy pods scan
    if re.search(r"\b(unhealthy|failing|crashing)\s+pods\b", msg, re.IGNORECASE):
        return ProposedAction(
            type="k8s_list_unhealthy_pods",
            title="List Unhealthy Pods",
            description="List pods that are failing/crashing/restarting excessively.",
            cluster=cluster,
            namespace=namespace,
            params={},
        )

    return None


def action_to_dict(action: ProposedAction) -> Dict[str, Any]:
    return action.model_dump()

