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

    # Scale deployment — e.g. "scale [deployment] api to 3 replicas"
    m = re.search(
        r"\bscale\s+(?:deployment\s+|deploy\s+)?([a-z0-9][a-z0-9-]*)\s+to\s+(\d+)\s+replicas?\b",
        msg,
        re.IGNORECASE,
    )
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

    # Restart deployment — e.g. "rollout restart [deployment] api" / "restart deployment api"
    m = re.search(
        r"\b(?:rollout\s+restart|restart)\s+(?:deployment\s+|deploy\s+)?([a-z0-9][a-z0-9-]*)\b",
        msg,
        re.IGNORECASE,
    )
    if m:
        name = m.group(1)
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

    # Create incident — e.g. "create incident database connection timeout"
    m = re.search(
        r"\b(?:create|open|file|report)\s+(?:an?\s+)?incident\s+(?:for\s+)?['\"]?(.+?)['\"]?\s*$",
        msg,
        re.IGNORECASE,
    )
    if m:
        title = m.group(1).strip()
        return ProposedAction(
            type="incident_create",
            title="Create Incident",
            description=f"Create a new incident: \"{title}\".",
            params={"incident_title": title},
        )

    # List incidents — e.g. "list open incidents", "show critical incidents"
    m = re.search(
        r"\b(?:list|show|display)\s+(?:(open|critical|high|medium|low|all)\s+)?incidents\b",
        msg,
        re.IGNORECASE,
    )
    if m:
        filter_val = (m.group(1) or "all").lower()
        # Determine if filter is a severity or a status
        severities = {"critical", "high", "medium", "low"}
        params: Dict[str, Any] = {}
        if filter_val in severities:
            params["severity"] = filter_val
        elif filter_val == "open":
            params["status"] = "open"
        return ProposedAction(
            type="incident_list",
            title="List Incidents",
            description=f"List {filter_val} incidents.",
            params=params,
        )

    # Resolve incident — e.g. "resolve incident database timeout"
    m = re.search(
        r"\b(?:resolve|close|fix)\s+incident\s+['\"]?(.+?)['\"]?\s*$",
        msg,
        re.IGNORECASE,
    )
    if m:
        title = m.group(1).strip()
        return ProposedAction(
            type="incident_resolve",
            title="Resolve Incident",
            description=f"Resolve incident matching \"{title}\".",
            params={"incident_title": title},
        )

    return None


def action_to_dict(action: ProposedAction) -> Dict[str, Any]:
    return action.model_dump()

