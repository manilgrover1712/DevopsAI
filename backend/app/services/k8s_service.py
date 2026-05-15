import yaml
from pathlib import Path
from typing import List, Optional
from datetime import datetime, timezone
from kubernetes import client, config
from kubernetes.client.rest import ApiException
from app.schemas.kubernetes import (
    K8sCluster, K8sNamespace, K8sPod, K8sContainerStatus, K8sPodLogs,
)

KUBECONFIG_PATH = Path.home() / ".kube" / "config"


def _humanize_age(dt: datetime) -> str:
    """Convert a datetime to a human-readable age string."""
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    delta = datetime.now(timezone.utc) - dt
    seconds = int(delta.total_seconds())
    if seconds < 60:
        return f"{seconds}s"
    elif seconds < 3600:
        return f"{seconds // 60}m"
    elif seconds < 86400:
        return f"{seconds // 3600}h"
    else:
        return f"{seconds // 86400}d"


def detect_clusters() -> tuple[List[K8sCluster], Optional[str]]:
    """Detect available clusters from kubeconfig."""
    clusters = []
    current_context = None

    if not KUBECONFIG_PATH.exists():
        return clusters, current_context

    try:
        with open(KUBECONFIG_PATH, "r") as f:
            kubeconfig = yaml.safe_load(f)

        current_context = kubeconfig.get("current-context")

        cluster_map = {}
        for cluster_entry in kubeconfig.get("clusters", []):
            name = cluster_entry.get("name", "")
            server = cluster_entry.get("cluster", {}).get("server", "")
            cluster_map[name] = server

        for ctx in kubeconfig.get("contexts", []):
            ctx_name = ctx.get("name", "")
            cluster_name = ctx.get("context", {}).get("cluster", "")
            server = cluster_map.get(cluster_name, "")
            clusters.append(K8sCluster(
                name=ctx_name,
                server=server,
                is_current=(ctx_name == current_context),
            ))
    except Exception:
        pass

    return clusters, current_context


def _get_client(cluster_name: Optional[str] = None) -> client.CoreV1Api:
    """Get a Kubernetes API client for the given cluster context."""
    try:
        if cluster_name:
            config.load_kube_config(context=cluster_name)
        else:
            config.load_kube_config()
    except Exception:
        config.load_incluster_config()
    return client.CoreV1Api()


def _get_apps_client(cluster_name: Optional[str] = None) -> client.AppsV1Api:
    """Get an AppsV1 client for the given cluster context."""
    try:
        if cluster_name:
            config.load_kube_config(context=cluster_name)
        else:
            config.load_kube_config()
    except Exception:
        config.load_incluster_config()
    return client.AppsV1Api()


def list_namespaces(cluster_name: Optional[str] = None) -> List[K8sNamespace]:
    """List all namespaces in a cluster."""
    try:
        v1 = _get_client(cluster_name)
        ns_list = v1.list_namespace()
        return [
            K8sNamespace(
                name=ns.metadata.name,
                status=ns.status.phase,
            )
            for ns in ns_list.items
        ]
    except Exception as e:
        return []


def _extract_container_status(container_statuses) -> tuple[List[K8sContainerStatus], int]:
    """Extract container status details and total restart count."""
    containers = []
    total_restarts = 0

    if not container_statuses:
        return containers, total_restarts

    for cs in container_statuses:
        total_restarts += cs.restart_count or 0
        state = "waiting"
        reason = None
        message = None

        if cs.state:
            if cs.state.running:
                state = "running"
            elif cs.state.waiting:
                state = "waiting"
                reason = cs.state.waiting.reason
                message = cs.state.waiting.message
            elif cs.state.terminated:
                state = "terminated"
                reason = cs.state.terminated.reason
                message = cs.state.terminated.message

        containers.append(K8sContainerStatus(
            name=cs.name,
            ready=cs.ready or False,
            restart_count=cs.restart_count or 0,
            state=state,
            reason=reason,
            message=message,
        ))

    return containers, total_restarts


def _determine_pod_status(pod) -> tuple[str, bool]:
    """Determine the display status and health of a pod."""
    phase = pod.status.phase or "Unknown"

    # Check for CrashLoopBackOff, Error, OOMKilled, etc.
    if pod.status.container_statuses:
        for cs in pod.status.container_statuses:
            if cs.state and cs.state.waiting and cs.state.waiting.reason:
                reason = cs.state.waiting.reason
                if reason in ("CrashLoopBackOff", "ImagePullBackOff", "ErrImagePull", "CreateContainerConfigError"):
                    return reason, False
            if cs.state and cs.state.terminated and cs.state.terminated.reason:
                reason = cs.state.terminated.reason
                if reason in ("OOMKilled", "Error"):
                    return reason, False

    # High restart count = unhealthy
    _, total_restarts = _extract_container_status(pod.status.container_statuses)
    if total_restarts > 5:
        return f"{phase} (Restarts: {total_restarts})", False

    is_healthy = phase in ("Running", "Succeeded")

    # Check if all containers are ready
    if phase == "Running" and pod.status.container_statuses:
        all_ready = all(cs.ready for cs in pod.status.container_statuses)
        if not all_ready:
            return "NotReady", False

    return phase, is_healthy


def list_pods(cluster_name: Optional[str] = None, namespace: str = "default") -> List[K8sPod]:
    """List pods in a namespace with detailed status."""
    try:
        v1 = _get_client(cluster_name)
        pod_list = v1.list_namespaced_pod(namespace=namespace)
        pods = []

        for pod in pod_list.items:
            containers, total_restarts = _extract_container_status(pod.status.container_statuses)
            status, is_healthy = _determine_pod_status(pod)

            ready_count = sum(1 for c in containers if c.ready)
            total_count = len(pod.spec.containers) if pod.spec.containers else 0

            age = _humanize_age(pod.metadata.creation_timestamp) if pod.metadata.creation_timestamp else "unknown"

            pods.append(K8sPod(
                name=pod.metadata.name,
                namespace=namespace,
                status=status,
                phase=pod.status.phase or "Unknown",
                ready=f"{ready_count}/{total_count}",
                restarts=total_restarts,
                age=age,
                node=pod.spec.node_name,
                ip=pod.status.pod_ip,
                containers=containers,
                is_healthy=is_healthy,
            ))

        return pods
    except Exception:
        return []


def get_pod_logs(
    cluster_name: Optional[str] = None,
    namespace: str = "default",
    pod_name: str = "",
    container: Optional[str] = None,
    tail_lines: int = 200,
) -> K8sPodLogs:
    """Fetch logs for a specific pod."""
    try:
        v1 = _get_client(cluster_name)
        kwargs = {"name": pod_name, "namespace": namespace, "tail_lines": tail_lines}
        if container:
            kwargs["container"] = container

        # Try current logs first
        try:
            logs = v1.read_namespaced_pod_log(**kwargs)
        except ApiException:
            # Try previous container logs for crashed pods
            kwargs["previous"] = True
            try:
                logs = v1.read_namespaced_pod_log(**kwargs)
            except ApiException:
                logs = "No logs available."

        return K8sPodLogs(
            pod_name=pod_name,
            namespace=namespace,
            container=container,
            logs=logs or "No logs available.",
        )
    except Exception as e:
        return K8sPodLogs(
            pod_name=pod_name,
            namespace=namespace,
            container=container,
            logs=f"Error fetching logs: {str(e)}",
        )


def find_failing_pods(cluster_name: Optional[str] = None, namespace: str = "default") -> List[K8sPod]:
    """Find all pods that are failing, crashing, or restarting excessively."""
    pods = list_pods(cluster_name, namespace)
    return [p for p in pods if not p.is_healthy]


def get_deployment_replicas(
    cluster_name: Optional[str],
    namespace: str,
    deployment_name: str,
) -> Optional[int]:
    try:
        api = _get_apps_client(cluster_name)
        dep = api.read_namespaced_deployment(name=deployment_name, namespace=namespace)
        return int(dep.spec.replicas or 0)
    except Exception:
        return None


def scale_deployment(
    cluster_name: Optional[str],
    namespace: str,
    deployment_name: str,
    replicas: int,
) -> int:
    api = _get_apps_client(cluster_name)
    body = {"spec": {"replicas": replicas}}
    api.patch_namespaced_deployment_scale(
        name=deployment_name,
        namespace=namespace,
        body=body,
    )
    return replicas


def restart_deployment(
    cluster_name: Optional[str],
    namespace: str,
    deployment_name: str,
    restarted_at_iso: str,
) -> None:
    api = _get_apps_client(cluster_name)
    body = {
        "spec": {
            "template": {
                "metadata": {
                    "annotations": {
                        "kubectl.kubernetes.io/restartedAt": restarted_at_iso,
                    }
                }
            }
        }
    }
    api.patch_namespaced_deployment(
        name=deployment_name,
        namespace=namespace,
        body=body,
    )
