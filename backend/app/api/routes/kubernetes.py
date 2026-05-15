from fastapi import APIRouter, Depends, Query
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from typing import Optional, List
from app.db.session import get_db
from app.models.user import User
from app.models.incident import Incident, IncidentSeverity, IncidentStatus
from app.schemas.kubernetes import (
    K8sClustersResponse, K8sNamespace, K8sPodsResponse, K8sPodLogs, K8sScanResult,
)
from app.core.deps import get_current_user
from app.services.k8s_service import (
    detect_clusters, list_namespaces, list_pods, get_pod_logs, find_failing_pods,
)

router = APIRouter(prefix="/k8s", tags=["Kubernetes"])


@router.get("/clusters", response_model=K8sClustersResponse)
async def get_clusters(current_user: User = Depends(get_current_user)):
    """Detect available Kubernetes clusters from kubeconfig."""
    clusters, current_context = detect_clusters()
    return K8sClustersResponse(clusters=clusters, current_context=current_context)


@router.get("/namespaces", response_model=List[K8sNamespace])
async def get_namespaces(
    cluster: Optional[str] = Query(None, description="Cluster context name"),
    current_user: User = Depends(get_current_user),
):
    """List namespaces in a cluster."""
    return list_namespaces(cluster)


@router.get("/pods", response_model=K8sPodsResponse)
async def get_pods(
    cluster: Optional[str] = Query(None),
    namespace: str = Query("default"),
    current_user: User = Depends(get_current_user),
):
    """List pods in a namespace with health status."""
    pods = list_pods(cluster, namespace)
    healthy = sum(1 for p in pods if p.is_healthy)
    return K8sPodsResponse(
        cluster=cluster or "current",
        namespace=namespace,
        pods=pods,
        total=len(pods),
        healthy=healthy,
        unhealthy=len(pods) - healthy,
    )


@router.get("/pods/{pod_name}/logs", response_model=K8sPodLogs)
async def get_logs(
    pod_name: str,
    cluster: Optional[str] = Query(None),
    namespace: str = Query("default"),
    container: Optional[str] = Query(None),
    tail: int = Query(200),
    current_user: User = Depends(get_current_user),
):
    """Fetch logs for a specific pod."""
    return get_pod_logs(cluster, namespace, pod_name, container, tail)


@router.post("/scan", response_model=K8sScanResult)
async def scan_and_create_incidents(
    cluster: Optional[str] = Query(None),
    namespace: str = Query("default"),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Scan for failing pods and auto-create incidents with logs."""
    failing = find_failing_pods(cluster, namespace)
    incidents_created = 0

    for pod in failing:
        # Check if incident already exists for this pod (avoid duplicates)
        existing = await db.execute(
            select(Incident).where(
                Incident.title.contains(pod.name),
                Incident.status != IncidentStatus.RESOLVED,
            )
        )
        if existing.scalar_one_or_none():
            continue

        # Fetch pod logs for the incident description
        log_data = get_pod_logs(cluster, namespace, pod.name)
        log_snippet = log_data.logs[-2000:] if len(log_data.logs) > 2000 else log_data.logs

        # Build container details
        container_details = []
        for c in pod.containers:
            detail = f"  - {c.name}: state={c.state}, restarts={c.restart_count}"
            if c.reason:
                detail += f", reason={c.reason}"
            if c.message:
                detail += f", message={c.message}"
            container_details.append(detail)

        # Determine severity based on status
        if pod.status in ("CrashLoopBackOff", "OOMKilled"):
            severity = IncidentSeverity.CRITICAL
        elif pod.status in ("Error", "Failed", "ImagePullBackOff"):
            severity = IncidentSeverity.HIGH
        else:
            severity = IncidentSeverity.MEDIUM

        title = f"[K8s] Pod {pod.name} — {pod.status}"
        description = (
            f"**Cluster:** {cluster or 'current'}\n"
            f"**Namespace:** {namespace}\n"
            f"**Pod:** {pod.name}\n"
            f"**Status:** {pod.status}\n"
            f"**Phase:** {pod.phase}\n"
            f"**Ready:** {pod.ready}\n"
            f"**Restarts:** {pod.restarts}\n"
            f"**Node:** {pod.node or 'N/A'}\n"
            f"**IP:** {pod.ip or 'N/A'}\n\n"
            f"**Container Status:**\n" + "\n".join(container_details) + "\n\n"
            f"**Recent Logs (last 2000 chars):**\n```\n{log_snippet}\n```"
        )

        incident = Incident(
            user_id=current_user.id,
            title=title,
            description=description,
            severity=severity,
            status=IncidentStatus.OPEN,
        )
        db.add(incident)
        incidents_created += 1

    if incidents_created > 0:
        await db.commit()

    return K8sScanResult(
        cluster=cluster or "current",
        namespace=namespace,
        failing_pods=failing,
        incidents_created=incidents_created,
    )
