import logging
import yaml
from pathlib import Path
from typing import List, Optional
from datetime import datetime, timezone
from kubernetes import client, config
from kubernetes.client.rest import ApiException
from app.config import get_settings

logger = logging.getLogger("opspilot.k8s")
from app.schemas.kubernetes import (
    K8sCluster,
    K8sNamespace,
    K8sPod,
    K8sContainerStatus,
    K8sPodLogs,
    K8sDeployment,
    K8sService,
    K8sStatefulSet,
    K8sDaemonSet,
    K8sIngress,
    K8sNamespaceOverview,
    K8sClusterDashboardItem,
    K8sDashboardSummary,
)

settings = get_settings()
KUBECONFIG_PATH = Path.home() / ".kube" / "config"


def _client_configuration(cluster_name: Optional[str] = None) -> client.Configuration:
    """Load kubeconfig with a bounded request timeout so unreachable clusters fail fast."""
    configuration = client.Configuration()
    configuration.timeout = settings.k8s_request_timeout_seconds
    try:
        if cluster_name:
            config.load_kube_config(context=cluster_name, client_configuration=configuration)
        else:
            config.load_kube_config(client_configuration=configuration)
    except Exception:
        config.load_incluster_config(client_configuration=configuration)
    return configuration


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


def friendly_cluster_name(cluster_ref: str) -> str:
    """Derive a short display name from kubeconfig cluster ARN or name."""
    if not cluster_ref:
        return "unknown"
    if "/cluster/" in cluster_ref:
        return cluster_ref.rsplit("/cluster/", 1)[-1]
    if cluster_ref.startswith("arn:"):
        tail = cluster_ref.split("/")[-1]
        return tail if tail else cluster_ref
    return cluster_ref


def short_server_url(server: str) -> str:
    if not server:
        return ""
    return server.replace("https://", "").replace("http://", "")[:48]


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
            cluster_ref = ctx.get("context", {}).get("cluster", "")
            server = cluster_map.get(cluster_ref, "")
            display = friendly_cluster_name(cluster_ref) or friendly_cluster_name(ctx_name) or ctx_name
            clusters.append(
                K8sCluster(
                    name=display,
                    context=ctx_name,
                    server=short_server_url(server),
                    is_current=(ctx_name == current_context),
                )
            )
    except Exception:
        pass

    return clusters, current_context


def _get_client(cluster_name: Optional[str] = None) -> client.CoreV1Api:
    """Get a Kubernetes API client for the given cluster context."""
    api_client = client.ApiClient(_client_configuration(cluster_name))
    return client.CoreV1Api(api_client)


def _get_apps_client(cluster_name: Optional[str] = None) -> client.AppsV1Api:
    """Get an AppsV1 client for the given cluster context."""
    api_client = client.ApiClient(_client_configuration(cluster_name))
    return client.AppsV1Api(api_client)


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
        logger.warning("k8s list call failed: %s", e)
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
    except Exception as e:
        logger.warning("k8s list call failed: %s", e)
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


def deployment_exists(
    cluster_name: Optional[str],
    namespace: str,
    deployment_name: str,
) -> Optional[bool]:
    """True if the deployment exists, False if confirmed missing (404),
    None if existence can't be determined (cluster unreachable)."""
    try:
        api = _get_apps_client(cluster_name)
        api.read_namespaced_deployment(name=deployment_name, namespace=namespace)
        return True
    except ApiException as e:
        if e.status == 404:
            return False
        return None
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


def _get_networking_client(cluster_name: Optional[str] = None):
    api_client = client.ApiClient(_client_configuration(cluster_name))
    return client.NetworkingV1Api(api_client)


def list_deployments(cluster_name: Optional[str] = None, namespace: str = "default") -> List[K8sDeployment]:
    try:
        api = _get_apps_client(cluster_name)
        items = api.list_namespaced_deployment(namespace=namespace).items
        result = []
        for dep in items:
            ready = dep.status.ready_replicas or 0
            replicas = dep.spec.replicas or 0
            available = dep.status.available_replicas or 0
            status = "Available" if ready == replicas and replicas > 0 else "Progressing"
            if replicas == 0:
                status = "ScaledToZero"
            age = _humanize_age(dep.metadata.creation_timestamp) if dep.metadata.creation_timestamp else "?"
            result.append(
                K8sDeployment(
                    name=dep.metadata.name,
                    namespace=namespace,
                    ready=f"{ready}/{replicas}",
                    replicas=replicas,
                    available=available,
                    age=age,
                    status=status,
                )
            )
        return result
    except Exception as e:
        logger.warning("k8s list call failed: %s", e)
        return []


def list_services(cluster_name: Optional[str] = None, namespace: str = "default") -> List[K8sService]:
    try:
        v1 = _get_client(cluster_name)
        items = v1.list_namespaced_service(namespace=namespace).items
        result = []
        for svc in items:
            ports = ",".join(
                f"{p.port}/{p.protocol}" for p in (svc.spec.ports or [])[:3]
            ) or "—"
            age = _humanize_age(svc.metadata.creation_timestamp) if svc.metadata.creation_timestamp else "?"
            result.append(
                K8sService(
                    name=svc.metadata.name,
                    namespace=namespace,
                    type=svc.spec.type or "ClusterIP",
                    cluster_ip=svc.spec.cluster_ip,
                    ports=ports,
                    age=age,
                )
            )
        return result
    except Exception as e:
        logger.warning("k8s list call failed: %s", e)
        return []


def list_statefulsets(cluster_name: Optional[str] = None, namespace: str = "default") -> List[K8sStatefulSet]:
    try:
        api = _get_apps_client(cluster_name)
        items = api.list_namespaced_stateful_set(namespace=namespace).items
        result = []
        for sts in items:
            ready = sts.status.ready_replicas or 0
            replicas = sts.spec.replicas or 0
            status = "Ready" if ready == replicas and replicas > 0 else "NotReady"
            age = _humanize_age(sts.metadata.creation_timestamp) if sts.metadata.creation_timestamp else "?"
            result.append(
                K8sStatefulSet(
                    name=sts.metadata.name,
                    namespace=namespace,
                    ready=f"{ready}/{replicas}",
                    replicas=replicas,
                    age=age,
                    status=status,
                )
            )
        return result
    except Exception as e:
        logger.warning("k8s list call failed: %s", e)
        return []


def list_daemonsets(cluster_name: Optional[str] = None, namespace: str = "default") -> List[K8sDaemonSet]:
    try:
        api = _get_apps_client(cluster_name)
        items = api.list_namespaced_daemon_set(namespace=namespace).items
        result = []
        for ds in items:
            ready = ds.status.number_ready or 0
            desired = ds.status.desired_number_scheduled or 0
            status = "Ready" if ready == desired and desired > 0 else "NotReady"
            age = _humanize_age(ds.metadata.creation_timestamp) if ds.metadata.creation_timestamp else "?"
            result.append(
                K8sDaemonSet(
                    name=ds.metadata.name,
                    namespace=namespace,
                    ready=f"{ready}/{desired}",
                    desired=desired,
                    age=age,
                    status=status,
                )
            )
        return result
    except Exception as e:
        logger.warning("k8s list call failed: %s", e)
        return []


def list_ingresses(cluster_name: Optional[str] = None, namespace: str = "default") -> List[K8sIngress]:
    try:
        net = _get_networking_client(cluster_name)
        items = net.list_namespaced_ingress(namespace=namespace).items
        result = []
        for ing in items:
            hosts = []
            for rule in ing.spec.rules or []:
                if rule.host:
                    hosts.append(rule.host)
            if hosts:
                hosts_str = ", ".join(hosts[:3])
            elif ing.status and ing.status.load_balancer and ing.status.load_balancer.ingress:
                lb = ing.status.load_balancer.ingress[0]
                hosts_str = lb.hostname or lb.ip or "—"
            else:
                hosts_str = "—"
            age = _humanize_age(ing.metadata.creation_timestamp) if ing.metadata.creation_timestamp else "?"
            result.append(
                K8sIngress(
                    name=ing.metadata.name,
                    namespace=namespace,
                    hosts=str(hosts_str)[:80],
                    age=age,
                    status="Active",
                )
            )
        return result
    except Exception as e:
        logger.warning("k8s list call failed: %s", e)
        return []


def get_namespace_overview(
    cluster_context: Optional[str],
    namespace: str = "default",
) -> K8sNamespaceOverview:
    clusters, _ = detect_clusters()
    display = cluster_context or "current"
    for c in clusters:
        if c.context == cluster_context or c.name == cluster_context:
            display = c.name
            break

    pods = list_pods(cluster_context, namespace)
    healthy = sum(1 for p in pods if p.is_healthy)
    return K8sNamespaceOverview(
        cluster=cluster_context or "current",
        cluster_display_name=display,
        namespace=namespace,
        pods_total=len(pods),
        pods_healthy=healthy,
        pods_unhealthy=len(pods) - healthy,
        deployments=len(list_deployments(cluster_context, namespace)),
        services=len(list_services(cluster_context, namespace)),
        statefulsets=len(list_statefulsets(cluster_context, namespace)),
        daemonsets=len(list_daemonsets(cluster_context, namespace)),
        ingresses=len(list_ingresses(cluster_context, namespace)),
    )


def get_k8s_dashboard_summary() -> K8sDashboardSummary:
    """Fast cluster summary for home dashboard — avoids scanning all pods cluster-wide."""
    clusters, _ = detect_clusters()
    items: List[K8sClusterDashboardItem] = []
    total_pods = 0
    total_unhealthy = 0

    for cluster in clusters:
        item = K8sClusterDashboardItem(
            name=cluster.name,
            context=cluster.context,
            is_current=cluster.is_current,
            connected=True,
        )
        # Only probe the current cluster to keep the dashboard API responsive
        if cluster.is_current:
            try:
                namespaces = list_namespaces(cluster.context)
                item.namespaces = len(namespaces)
                ns = "default"
                if namespaces and not any(n.name == "default" for n in namespaces):
                    ns = namespaces[0].name
                pods = list_pods(cluster.context, ns)
                item.pods_total = len(pods)
                item.pods_unhealthy = sum(1 for p in pods if not p.is_healthy)
                item.deployments = len(list_deployments(cluster.context, ns))
                item.services = len(list_services(cluster.context, ns))
            except Exception as e:
                item.connected = False
                item.error = str(e)[:120]

        total_pods += item.pods_total
        total_unhealthy += item.pods_unhealthy
        items.append(item)

    return K8sDashboardSummary(
        clusters=items,
        total_clusters=len(items),
        total_pods=total_pods,
        total_unhealthy_pods=total_unhealthy,
    )
