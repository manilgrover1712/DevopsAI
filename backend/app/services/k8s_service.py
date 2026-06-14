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
    K8sNode,
    K8sClusterResources,
    K8sNodeDescribe,
    K8sNodeCondition,
    K8sNodePod,
    K8sNodeTaint,
    K8sConfigMap,
    K8sConfigMapDescribe,
    K8sDeploymentDescribe,
    K8sServicePort,
    K8sEndpoint,
    K8sServiceDescribe,
    K8sIngressRule,
    K8sTLSEntry,
    K8sIngressDescribe,
    K8sResourceYaml,
    K8sDeleteResponse,
    K8sPodCondition,
    K8sEvent,
    K8sTopologyNode,
    K8sTopologyEdge,
    K8sDeploymentTopology,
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


def _detect_provider(context_name: str, cluster_ref: str, user_ref: str, kubeconfig: dict) -> str:
    """Detect the cloud provider from kubeconfig context, cluster name, or exec command."""
    ctx_lower = (context_name or "").lower()
    cluster_lower = (cluster_ref or "").lower()

    # EKS: ARN format or 'eks' in name
    if cluster_ref.startswith("arn:aws:") or "eks" in ctx_lower or "eks" in cluster_lower:
        return "eks"
    # GKE: context starts with 'gke_' or cluster name starts with 'gke_'
    if ctx_lower.startswith("gke_") or cluster_lower.startswith("gke_"):
        return "gke"
    # AKS: common patterns
    if "aks" in ctx_lower or "aks" in cluster_lower or "azure" in ctx_lower:
        return "aks"

    # Fall back to checking the user exec command in kubeconfig
    for u in kubeconfig.get("users", []):
        if u.get("name") == user_ref:
            exec_cmd = (u.get("user", {}).get("exec", {}) or {}).get("command", "")
            if "aws" in exec_cmd:
                return "eks"
            if "kubelogin" in exec_cmd or "az " in exec_cmd:
                return "aks"
            if "gcloud" in exec_cmd or "gke-gcloud" in exec_cmd:
                return "gke"

    return "generic"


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
            user_ref = ctx.get("context", {}).get("user", "")
            server = cluster_map.get(cluster_ref, "")
            display = friendly_cluster_name(cluster_ref) or friendly_cluster_name(ctx_name) or ctx_name
            provider = _detect_provider(ctx_name, cluster_ref, user_ref, kubeconfig)
            clusters.append(
                K8sCluster(
                    name=display,
                    context=ctx_name,
                    server=short_server_url(server),
                    is_current=(ctx_name == current_context),
                    provider=provider,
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


def get_pod_describe(
    cluster_name: Optional[str] = None,
    namespace: str = "default",
    pod_name: str = "",
):
    """Fetch enriched pod describe data: conditions, events, resource requests/limits."""
    from app.schemas.kubernetes import K8sPodDescribe, K8sPodCondition, K8sEvent, K8sContainerResources

    try:
        v1 = _get_client(cluster_name)
        pod = v1.read_namespaced_pod(name=pod_name, namespace=namespace)

        conditions = []
        for c in (pod.status.conditions or []):
            conditions.append(K8sPodCondition(
                type=c.type,
                status=c.status,
                reason=c.reason,
                message=c.message,
                last_transition=c.last_transition_time.isoformat() if c.last_transition_time else None,
            ))

        containers_resources = []
        for c in (pod.spec.containers or []):
            res = c.resources
            requests = {}
            limits = {}
            if res and res.requests:
                requests = {k: str(v) for k, v in res.requests.items()}
            if res and res.limits:
                limits = {k: str(v) for k, v in res.limits.items()}
            containers_resources.append(K8sContainerResources(
                name=c.name,
                image=c.image,
                requests=requests,
                limits=limits,
            ))

        events = []
        try:
            event_list = v1.list_namespaced_event(
                namespace=namespace,
                field_selector=f"involvedObject.name={pod_name}",
            )
            sorted_events = sorted(
                event_list.items,
                key=lambda e: (e.last_timestamp or e.event_time or datetime.min.replace(tzinfo=timezone.utc)),
                reverse=True,
            )
            for e in sorted_events[:15]:
                events.append(K8sEvent(
                    type=e.type or "Normal",
                    reason=e.reason,
                    message=e.message,
                    count=e.count or 1,
                    last_time=e.last_timestamp.isoformat() if e.last_timestamp else None,
                ))
        except Exception:
            pass

        return K8sPodDescribe(
            name=pod_name,
            namespace=namespace,
            node=pod.spec.node_name,
            node_selector=dict(pod.spec.node_selector or {}),
            conditions=conditions,
            containers=containers_resources,
            events=events,
        )
    except Exception as e:
        logger.warning("get_pod_describe failed for %s: %s", pod_name, e)
        return K8sPodDescribe(name=pod_name, namespace=namespace)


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


def _classify_k8s_error(exc: Exception) -> tuple[str, str]:
    """Return (human_message, error_type) for a k8s API error."""
    msg = str(exc)
    if "ConnectTimeout" in msg or "connect timeout" in msg.lower() or "timed out" in msg.lower():
        return "Cluster API server is unreachable (connection timed out)", "network"
    if "Max retries exceeded" in msg or "Connection refused" in msg:
        return "Cannot reach cluster API server (connection refused / max retries)", "network"
    if "401" in msg or "Unauthorized" in msg:
        return "Authentication failed — check that credentials are valid and auth plugin is installed", "auth"
    if "403" in msg or "Forbidden" in msg:
        return "Authorisation denied — the current user/role lacks permissions", "auth"
    if "exec" in msg.lower() and ("not found" in msg.lower() or "no such file" in msg.lower()):
        return "Exec auth plugin binary not found in container PATH", "auth"
    if "CERTIFICATE" in msg or "ssl" in msg.lower() or "certificate" in msg.lower():
        return "TLS/certificate error — the cluster certificate may be expired or untrusted", "network"
    return f"Cluster error: {msg[:120]}", "unknown"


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

    base = dict(
        cluster=cluster_context or "current",
        cluster_display_name=display,
        namespace=namespace,
    )

    # Probe connectivity first — list_namespaces raises on auth/network failures
    try:
        v1 = _get_client(cluster_context)
        v1.list_namespace(_request_timeout=settings.k8s_request_timeout_seconds)
    except Exception as exc:
        human_msg, err_type = _classify_k8s_error(exc)
        logger.warning("Cluster %s unreachable: %s", cluster_context, exc)
        return K8sNamespaceOverview(**base, error=human_msg, error_type=err_type)

    pods = list_pods(cluster_context, namespace)
    healthy = sum(1 for p in pods if p.is_healthy)
    return K8sNamespaceOverview(
        **base,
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


# ─────────────────────────────────────────────────────────────────────────────
# Node & cluster-resource functions
# ─────────────────────────────────────────────────────────────────────────────

def _parse_cpu_millicores(cpu_str: str) -> int:
    """Parse a Kubernetes CPU quantity string to millicores.

    Examples: "4" → 4000, "500m" → 500, "2.5" → 2500
    """
    if not cpu_str:
        return 0
    cpu_str = cpu_str.strip()
    if cpu_str.endswith("m"):
        try:
            return int(float(cpu_str[:-1]))
        except ValueError:
            return 0
    try:
        return int(float(cpu_str) * 1000)
    except ValueError:
        return 0


def _parse_memory_bytes(mem_str: str) -> int:
    """Parse a Kubernetes memory quantity string to bytes.

    Examples: "8Gi" → 8589934592, "512Mi" → 536870912, "2048Ki" → 2097152
    Handles binary suffixes (Ki/Mi/Gi/Ti/Pi) and decimal (k/M/G/T).
    """
    if not mem_str:
        return 0
    mem_str = mem_str.strip()
    binary = {"Ki": 1024, "Mi": 1024**2, "Gi": 1024**3, "Ti": 1024**4, "Pi": 1024**5}
    decimal = {"k": 1000, "M": 1000**2, "G": 1000**3, "T": 1000**4}
    for suffix, mult in binary.items():
        if mem_str.endswith(suffix):
            try:
                return int(float(mem_str[: -len(suffix)]) * mult)
            except ValueError:
                return 0
    for suffix, mult in decimal.items():
        if mem_str.endswith(suffix):
            try:
                return int(float(mem_str[: -len(suffix)]) * mult)
            except ValueError:
                return 0
    try:
        return int(mem_str)
    except ValueError:
        return 0


def _fmt_cpu_cores(millicores: int) -> str:
    """Convert millicores to a human-readable core string."""
    if millicores == 0:
        return "0 cores"
    cores = millicores / 1000
    if cores >= 10:
        return f"{cores:.0f} cores"
    return f"{cores:.1f} cores"


def _fmt_memory(bytes_val: int) -> str:
    """Convert bytes to the largest sensible binary unit."""
    if bytes_val == 0:
        return "0 B"
    for unit, threshold in [("TiB", 1024**4), ("GiB", 1024**3), ("MiB", 1024**2), ("KiB", 1024)]:
        if bytes_val >= threshold:
            val = bytes_val / threshold
            return f"{val:.1f} {unit}"
    return f"{bytes_val} B"


def list_nodes(cluster_name: Optional[str] = None) -> List[K8sNode]:
    """List all nodes in the cluster with capacity and allocatable resources."""
    try:
        v1 = _get_client(cluster_name)
        node_list = v1.list_node()
        result = []
        for node in node_list.items:
            # Ready status
            status = "NotReady"
            for cond in (node.status.conditions or []):
                if cond.type == "Ready" and cond.status == "True":
                    status = "Ready"
                    break

            # Roles from labels
            labels = node.metadata.labels or {}
            roles = []
            if labels.get("node-role.kubernetes.io/control-plane") is not None:
                roles.append("control-plane")
            elif labels.get("node-role.kubernetes.io/master") is not None:
                roles.append("control-plane")
            if not roles:
                roles.append("worker")

            capacity = node.status.capacity or {}
            allocatable = node.status.allocatable or {}

            # Internal IP
            internal_ip = None
            for addr in (node.status.addresses or []):
                if addr.type == "InternalIP":
                    internal_ip = addr.address
                    break

            age = _humanize_age(node.metadata.creation_timestamp) if node.metadata.creation_timestamp else "?"

            result.append(K8sNode(
                name=node.metadata.name,
                status=status,
                roles=roles,
                cpu_capacity=capacity.get("cpu", "—"),
                memory_capacity=capacity.get("memory", "—"),
                cpu_allocatable=allocatable.get("cpu", "—"),
                memory_allocatable=allocatable.get("memory", "—"),
                pods_allocatable=int(allocatable.get("pods", 0)),
                k8s_version=node.status.node_info.kubelet_version if node.status.node_info else "—",
                os_image=node.status.node_info.os_image if node.status.node_info else "—",
                age=age,
                internal_ip=internal_ip,
            ))
        return result
    except Exception as e:
        logger.warning("list_nodes failed: %s", e)
        return []


def get_cluster_resources(cluster_name: Optional[str] = None) -> K8sClusterResources:
    """Aggregate cluster-wide resource capacity, allocatable, requested, and limits.

    Optionally includes real usage from metrics-server if available.
    """
    nodes = list_nodes(cluster_name)

    # Sum capacity and allocatable across all nodes
    cpu_cap_m = sum(_parse_cpu_millicores(n.cpu_capacity) for n in nodes)
    cpu_alloc_m = sum(_parse_cpu_millicores(n.cpu_allocatable) for n in nodes)
    mem_cap_b = sum(_parse_memory_bytes(n.memory_capacity) for n in nodes)
    mem_alloc_b = sum(_parse_memory_bytes(n.memory_allocatable) for n in nodes)
    pods_alloc = sum(n.pods_allocatable for n in nodes)
    nodes_ready = sum(1 for n in nodes if n.status == "Ready")

    # Sum resource requests and limits from all pods (all namespaces)
    cpu_req_m = 0
    cpu_lim_m = 0
    mem_req_b = 0
    mem_lim_b = 0
    pods_running = 0
    try:
        v1 = _get_client(cluster_name)
        all_pods = v1.list_pod_for_all_namespaces().items
        for pod in all_pods:
            if pod.status.phase in ("Running", "Pending"):
                pods_running += 1
                for c in (pod.spec.containers or []):
                    res = c.resources
                    if res and res.requests:
                        cpu_req_m += _parse_cpu_millicores(res.requests.get("cpu", "0"))
                        mem_req_b += _parse_memory_bytes(res.requests.get("memory", "0"))
                    if res and res.limits:
                        cpu_lim_m += _parse_cpu_millicores(res.limits.get("cpu", "0"))
                        mem_lim_b += _parse_memory_bytes(res.limits.get("memory", "0"))
    except Exception as e:
        logger.warning("get_cluster_resources pod-scan failed: %s", e)

    # Try metrics-server for real usage (optional, gracefully absent)
    cpu_used_m: Optional[int] = None
    mem_used_b: Optional[int] = None
    try:
        custom = client.CustomObjectsApi(client.ApiClient(_client_configuration(cluster_name)))
        metrics = custom.list_cluster_custom_object("metrics.k8s.io", "v1beta1", "nodes")
        total_cpu_used = 0
        total_mem_used = 0
        for item in metrics.get("items", []):
            usage = item.get("usage", {})
            total_cpu_used += _parse_cpu_millicores(usage.get("cpu", "0"))
            total_mem_used += _parse_memory_bytes(usage.get("memory", "0"))
        cpu_used_m = total_cpu_used
        mem_used_b = total_mem_used
    except Exception:
        pass  # metrics-server absent or unreachable — not an error

    # Compute percentages (requested / allocatable, capped at 100)
    cpu_req_pct = min(round(cpu_req_m / cpu_alloc_m * 100, 1) if cpu_alloc_m > 0 else 0.0, 100.0)
    mem_req_pct = min(round(mem_req_b / mem_alloc_b * 100, 1) if mem_alloc_b > 0 else 0.0, 100.0)

    return K8sClusterResources(
        nodes_total=len(nodes),
        nodes_ready=nodes_ready,
        cpu_capacity_m=cpu_cap_m,
        cpu_allocatable_m=cpu_alloc_m,
        cpu_requested_m=cpu_req_m,
        cpu_limits_m=cpu_lim_m,
        cpu_used_m=cpu_used_m,
        memory_capacity_bytes=mem_cap_b,
        memory_allocatable_bytes=mem_alloc_b,
        memory_requested_bytes=mem_req_b,
        memory_limits_bytes=mem_lim_b,
        memory_used_bytes=mem_used_b,
        pods_allocatable=pods_alloc,
        pods_running=pods_running,
        cpu_request_pct=cpu_req_pct,
        memory_request_pct=mem_req_pct,
        cpu_allocatable_display=_fmt_cpu_cores(cpu_alloc_m),
        memory_allocatable_display=_fmt_memory(mem_alloc_b),
        cpu_requested_display=_fmt_cpu_cores(cpu_req_m),
        memory_requested_display=_fmt_memory(mem_req_b),
        cpu_used_display=_fmt_cpu_cores(cpu_used_m) if cpu_used_m is not None else None,
        memory_used_display=_fmt_memory(mem_used_b) if mem_used_b is not None else None,
    )


def get_node_describe(cluster_name: Optional[str] = None, node_name: str = "") -> K8sNodeDescribe:
    """Fetch rich node detail: conditions, cluster-scoped events, pods on node, and resource allocation."""
    _empty = K8sNodeDescribe(
        name=node_name, status="Unknown", roles=[],
        cpu_capacity="—", memory_capacity="—", pods_capacity=0,
        cpu_allocatable="—", memory_allocatable="—", pods_allocatable=0,
        cpu_requested_m=0, memory_requested_bytes=0,
        cpu_requested_display="—", memory_requested_display="—",
        cpu_request_pct=0.0, memory_request_pct=0.0,
        k8s_version="—", os_image="—", age="?",
    )
    try:
        v1 = _get_client(cluster_name)
        node = v1.read_node(name=node_name)
        info = node.status.node_info

        # Extended info from node_info
        kernel_version = info.kernel_version if info else None
        container_runtime = info.container_runtime_version if info else None
        architecture = info.architecture if info else None
        k8s_version = info.kubelet_version if info else "—"
        os_image = info.os_image if info else "—"

        # IPs
        internal_ip = None
        external_ip = None
        for addr in (node.status.addresses or []):
            if addr.type == "InternalIP":
                internal_ip = addr.address
            elif addr.type == "ExternalIP":
                external_ip = addr.address

        # Roles
        labels = node.metadata.labels or {}
        roles = []
        if (labels.get("node-role.kubernetes.io/control-plane") is not None
                or labels.get("node-role.kubernetes.io/master") is not None):
            roles.append("control-plane")
        if not roles:
            roles.append("worker")

        # Instance type — standard label, then legacy, then GKE variant
        instance_type = (
            labels.get("node.kubernetes.io/instance-type")
            or labels.get("beta.kubernetes.io/instance-type")
            or labels.get("cloud.google.com/machine-type")
        ) or None

        # Node group — provider labels in priority order
        node_group = (
            labels.get("eks.amazonaws.com/nodegroup")
            or labels.get("alpha.eksctl.io/nodegroup-name")
            or labels.get("cloud.google.com/gke-nodepool")
            or labels.get("kubernetes.azure.com/agentpool")
            or labels.get("agentpool")
            or labels.get("kops.k8s.io/instancegroup")
        ) or None

        # Taints from node.spec
        taints = []
        for t in (node.spec.taints or []):
            taints.append(K8sNodeTaint(
                key=t.key,
                value=t.value,
                effect=t.effect or "NoSchedule",
            ))

        # Status
        status = "NotReady"
        for cond in (node.status.conditions or []):
            if cond.type == "Ready" and cond.status == "True":
                status = "Ready"
                break

        # Capacity / allocatable
        cap = node.status.capacity or {}
        alloc = node.status.allocatable or {}
        cpu_alloc_m = _parse_cpu_millicores(alloc.get("cpu", "0"))
        mem_alloc_b = _parse_memory_bytes(alloc.get("memory", "0"))
        pods_capacity = int(cap.get("pods", 0))
        pods_allocatable_count = int(alloc.get("pods", 0))

        # Age
        age = _humanize_age(node.metadata.creation_timestamp) if node.metadata.creation_timestamp else "?"

        # Conditions — sort Ready first, then others
        conditions = []
        for c in (node.status.conditions or []):
            conditions.append(K8sNodeCondition(
                type=c.type,
                status=c.status,
                reason=c.reason,
                message=c.message,
                last_transition=c.last_transition_time.isoformat() if c.last_transition_time else None,
            ))
        # Non-True (problem) conditions first
        conditions.sort(key=lambda c: (c.status == "True", c.type))

        # Pods on this node
        pod_list = v1.list_pod_for_all_namespaces(field_selector=f"spec.nodeName={node_name}")
        cpu_req_m = 0
        mem_req_b = 0
        node_pods = []
        pods_running = 0
        for p in pod_list.items:
            phase = p.status.phase or "Unknown"
            if phase in ("Running", "Pending"):
                pods_running += 1

            containers, total_restarts = _extract_container_status(p.status.container_statuses)
            ready_count = sum(1 for c in containers if c.ready)
            total_count = len(p.spec.containers) if p.spec.containers else 0
            pod_status, _ = _determine_pod_status(p)

            # Sum resource requests for this pod
            pod_cpu_req_m = 0
            pod_mem_req_b = 0
            for c in (p.spec.containers or []):
                res = c.resources
                if res and res.requests:
                    pod_cpu_req_m += _parse_cpu_millicores(res.requests.get("cpu", "0"))
                    pod_mem_req_b += _parse_memory_bytes(res.requests.get("memory", "0"))

            cpu_req_m += pod_cpu_req_m
            mem_req_b += pod_mem_req_b

            pod_age = _humanize_age(p.metadata.creation_timestamp) if p.metadata.creation_timestamp else "?"
            # Format per-pod resource display
            cpu_req_display = f"{pod_cpu_req_m}m" if pod_cpu_req_m > 0 else None
            mem_req_display = _fmt_memory(pod_mem_req_b) if pod_mem_req_b > 0 else None

            node_pods.append(K8sNodePod(
                name=p.metadata.name,
                namespace=p.metadata.namespace or "default",
                status=pod_status,
                ready=f"{ready_count}/{total_count}",
                restarts=total_restarts,
                cpu_requested=cpu_req_display,
                memory_requested=mem_req_display,
                age=pod_age,
            ))

        # Sort pods: unhealthy first, then by name
        node_pods.sort(key=lambda p: (p.status in ("Running",), p.name))

        # Compute percentages
        cpu_req_pct = min(round(cpu_req_m / cpu_alloc_m * 100, 1) if cpu_alloc_m > 0 else 0.0, 100.0)
        mem_req_pct = min(round(mem_req_b / mem_alloc_b * 100, 1) if mem_alloc_b > 0 else 0.0, 100.0)

        # Events — cluster-scoped for this node
        events = []
        try:
            from app.schemas.kubernetes import K8sEvent as K8sEventSchema
            ev_list = v1.list_event_for_all_namespaces(
                field_selector=f"involvedObject.name={node_name},involvedObject.kind=Node"
            )
            sorted_evs = sorted(
                ev_list.items,
                key=lambda e: (e.last_timestamp or e.event_time or datetime.min.replace(tzinfo=timezone.utc)),
                reverse=True,
            )
            for e in sorted_evs[:20]:
                events.append(K8sEventSchema(
                    type=e.type or "Normal",
                    reason=e.reason,
                    message=e.message,
                    count=e.count or 1,
                    last_time=e.last_timestamp.isoformat() if e.last_timestamp else None,
                ))
        except Exception:
            pass

        # Optional metrics-server — per-node usage
        cpu_used_m: Optional[int] = None
        mem_used_b: Optional[int] = None
        try:
            custom = client.CustomObjectsApi(client.ApiClient(_client_configuration(cluster_name)))
            node_metrics = custom.get_cluster_custom_object("metrics.k8s.io", "v1beta1", "nodes", node_name)
            usage = node_metrics.get("usage", {})
            cpu_used_m = _parse_cpu_millicores(usage.get("cpu", "0"))
            mem_used_b = _parse_memory_bytes(usage.get("memory", "0"))
        except Exception:
            pass  # metrics-server absent — not an error

        return K8sNodeDescribe(
            name=node_name,
            status=status,
            roles=roles,
            internal_ip=internal_ip,
            external_ip=external_ip,
            cpu_capacity=cap.get("cpu", "—"),
            memory_capacity=cap.get("memory", "—"),
            pods_capacity=pods_capacity,
            cpu_allocatable=alloc.get("cpu", "—"),
            memory_allocatable=alloc.get("memory", "—"),
            pods_allocatable=pods_allocatable_count,
            cpu_requested_m=cpu_req_m,
            memory_requested_bytes=mem_req_b,
            cpu_requested_display=_fmt_cpu_cores(cpu_req_m),
            memory_requested_display=_fmt_memory(mem_req_b),
            cpu_request_pct=cpu_req_pct,
            memory_request_pct=mem_req_pct,
            cpu_used_m=cpu_used_m,
            memory_used_bytes=mem_used_b,
            cpu_used_display=_fmt_cpu_cores(cpu_used_m) if cpu_used_m is not None else None,
            memory_used_display=_fmt_memory(mem_used_b) if mem_used_b is not None else None,
            k8s_version=k8s_version,
            os_image=os_image,
            kernel_version=kernel_version,
            container_runtime=container_runtime,
            architecture=architecture,
            age=age,
            conditions=conditions,
            events=events,
            pods=node_pods,
            pods_running=pods_running,
            pods_total=len(node_pods),
            instance_type=instance_type,
            node_group=node_group,
            taints=taints,
            cpu_allocatable_display=_fmt_cpu_cores(cpu_alloc_m),
            memory_allocatable_display=_fmt_memory(mem_alloc_b),
        )
    except Exception as e:
        logger.warning("get_node_describe failed for %s: %s", node_name, e)
        return _empty


# ─────────────────────────────────────────────────────────────────────────────
# Helper: shared event fetcher
# ─────────────────────────────────────────────────────────────────────────────

def _fetch_namespaced_events(v1, namespace: str, resource_name: str) -> List[K8sEvent]:
    """Fetch K8s events for any namespaced resource by name, newest-first, top 15."""
    try:
        event_list = v1.list_namespaced_event(
            namespace=namespace,
            field_selector=f"involvedObject.name={resource_name}",
        )
        evts = sorted(
            event_list.items,
            key=lambda e: (e.last_timestamp or e.event_time or datetime.min.replace(tzinfo=timezone.utc)),
            reverse=True,
        )[:15]
        return [
            K8sEvent(
                type=e.type or "Normal",
                reason=e.reason,
                message=e.message,
                count=e.count or 1,
                last_time=_humanize_age(e.last_timestamp) if e.last_timestamp else None,
            )
            for e in evts
        ]
    except Exception:
        return []


# ─────────────────────────────────────────────────────────────────────────────
# ConfigMap functions
# ─────────────────────────────────────────────────────────────────────────────

def list_configmaps(cluster_name: Optional[str] = None, namespace: str = "default") -> List[K8sConfigMap]:
    """List ConfigMaps in a namespace."""
    try:
        v1 = _get_client(cluster_name)
        cm_list = v1.list_namespaced_config_map(namespace=namespace)
        result = []
        for cm in cm_list.items:
            keys = list(cm.data.keys() if cm.data else [])
            if cm.binary_data:
                keys += [f"{k} [binary]" for k in cm.binary_data.keys()]
            result.append(K8sConfigMap(
                name=cm.metadata.name,
                namespace=namespace,
                data_keys=keys,
                age=_humanize_age(cm.metadata.creation_timestamp) if cm.metadata.creation_timestamp else "—",
            ))
        return result
    except Exception as e:
        logger.warning("list_configmaps failed: %s", e)
        return []


def get_configmap_describe(
    cluster_name: Optional[str],
    namespace: str,
    cm_name: str,
) -> K8sConfigMapDescribe:
    """Fetch full ConfigMap details including data and events."""
    try:
        v1 = _get_client(cluster_name)
        cm = v1.read_namespaced_config_map(name=cm_name, namespace=namespace)

        labels = dict(cm.metadata.labels or {})
        # Strip the last-applied-configuration annotation — it's huge and not useful in UI
        raw_annots = dict(cm.metadata.annotations or {})
        raw_annots.pop("kubectl.kubernetes.io/last-applied-configuration", None)

        data = dict(cm.data or {})
        if cm.binary_data:
            for k in cm.binary_data.keys():
                data[f"{k} [binary]"] = "[binary data — not displayed]"

        events = _fetch_namespaced_events(v1, namespace, cm_name)
        age = _humanize_age(cm.metadata.creation_timestamp) if cm.metadata.creation_timestamp else "—"

        return K8sConfigMapDescribe(
            name=cm_name,
            namespace=namespace,
            labels=labels,
            annotations=raw_annots,
            data=data,
            events=events,
            age=age,
        )
    except Exception as e:
        logger.warning("get_configmap_describe failed for %s: %s", cm_name, e)
        raise


# ─────────────────────────────────────────────────────────────────────────────
# Deployment describe
# ─────────────────────────────────────────────────────────────────────────────

def get_deployment_describe(
    cluster_name: Optional[str],
    namespace: str,
    dep_name: str,
) -> K8sDeploymentDescribe:
    """Rich deployment details: replicas, strategy, pods, conditions, events."""
    try:
        v1 = _get_client(cluster_name)
        apps = _get_apps_client(cluster_name)
        dep = apps.read_namespaced_deployment(name=dep_name, namespace=namespace)

        status = dep.status or {}
        spec = dep.spec or {}

        strategy = (spec.strategy.type if spec.strategy else "") or ""
        max_surge = None
        max_unavailable = None
        if spec.strategy and spec.strategy.rolling_update:
            ru = spec.strategy.rolling_update
            max_surge = str(ru.max_surge) if ru.max_surge is not None else None
            max_unavailable = str(ru.max_unavailable) if ru.max_unavailable is not None else None

        selector = {}
        if spec.selector and spec.selector.match_labels:
            selector = dict(spec.selector.match_labels)

        # Conditions
        conditions = []
        for cond in (status.conditions or []):
            conditions.append(K8sPodCondition(
                type=cond.type,
                status=cond.status,
                reason=cond.reason,
                message=cond.message,
                last_transition=_humanize_age(cond.last_transition_time) if cond.last_transition_time else None,
            ))

        # Pods matching the deployment selector
        node_pods: List[K8sNodePod] = []
        if selector:
            label_sel = ",".join(f"{k}={v}" for k, v in selector.items())
            try:
                pod_list = v1.list_namespaced_pod(namespace=namespace, label_selector=label_sel)
                for p in pod_list.items:
                    _, total_restarts = _extract_container_status(p.status.container_statuses)
                    phase = (p.status.phase or "Unknown")
                    containers = p.spec.containers or []
                    total_c = len(containers)
                    ready_c = sum(
                        1 for cs in (p.status.container_statuses or []) if cs.ready
                    )
                    # CPU / memory requests for this pod
                    cpu_req_m = 0
                    mem_req_b = 0
                    for c in containers:
                        if c.resources and c.resources.requests:
                            cpu_req_m += _parse_cpu_millicores(c.resources.requests.get("cpu", "0"))
                            mem_req_b += _parse_memory_bytes(c.resources.requests.get("memory", "0"))
                    node_pods.append(K8sNodePod(
                        name=p.metadata.name,
                        namespace=namespace,
                        status=phase,
                        ready=f"{ready_c}/{total_c}",
                        restarts=total_restarts,
                        cpu_requested=_fmt_cpu_cores(cpu_req_m) if cpu_req_m else None,
                        memory_requested=_fmt_memory(mem_req_b) if mem_req_b else None,
                        age=_humanize_age(p.metadata.creation_timestamp) if p.metadata.creation_timestamp else "—",
                    ))
            except Exception:
                pass

        events = _fetch_namespaced_events(v1, namespace, dep_name)
        age = _humanize_age(dep.metadata.creation_timestamp) if dep.metadata.creation_timestamp else "—"

        return K8sDeploymentDescribe(
            name=dep_name,
            namespace=namespace,
            replicas=spec.replicas or 0,
            ready_replicas=getattr(status, "ready_replicas", None) or 0,
            available_replicas=getattr(status, "available_replicas", None) or 0,
            updated_replicas=getattr(status, "updated_replicas", None) or 0,
            strategy=strategy,
            max_surge=max_surge,
            max_unavailable=max_unavailable,
            selector=selector,
            labels=dict(dep.metadata.labels or {}),
            conditions=conditions,
            events=events,
            pods=node_pods,
            age=age,
        )
    except Exception as e:
        logger.warning("get_deployment_describe failed for %s: %s", dep_name, e)
        raise


def get_deployment_topology(
    cluster_name: Optional[str],
    namespace: str,
    dep_name: str,
) -> K8sDeploymentTopology:
    """Return topology nodes + edges: Deployment → Pods, Services, ConfigMaps, Ingresses."""
    v1 = _get_client(cluster_name)
    apps = _get_apps_client(cluster_name)

    dep = apps.read_namespaced_deployment(name=dep_name, namespace=namespace)
    spec = dep.spec or {}
    status = dep.status or {}
    selector: dict = dict(spec.selector.match_labels or {}) if spec.selector else {}
    ready_r = getattr(status, "ready_replicas", None) or 0
    desired_r = getattr(spec, "replicas", None) or 0
    dep_status = "healthy" if desired_r > 0 and ready_r >= desired_r else "degraded" if desired_r > 0 else "unknown"

    dep_id = f"deployment/{dep_name}"
    nodes: list = [K8sTopologyNode(
        id=dep_id, kind="Deployment", name=dep_name, namespace=namespace,
        status=dep_status, detail=f"{ready_r}/{desired_r} ready",
    )]
    edges: list = []

    # Pods matching the selector
    pod_nodes: list = []
    if selector:
        label_sel = ",".join(f"{k}={v}" for k, v in selector.items())
        try:
            for p in v1.list_namespaced_pod(namespace=namespace, label_selector=label_sel).items:
                phase = (p.status.phase if p.status else None) or "Unknown"
                pod_status = "healthy" if phase == "Running" else "pending" if phase == "Pending" else "degraded"
                pod_id = f"pod/{p.metadata.name}"
                pod_nodes.append(K8sTopologyNode(id=pod_id, kind="Pod", name=p.metadata.name,
                                                  namespace=namespace, status=pod_status, detail=phase))
                edges.append(K8sTopologyEdge(source=dep_id, target=pod_id, style="solid"))
        except Exception:
            pass
    nodes.extend(pod_nodes)

    # ConfigMaps referenced in pod template volumes / envFrom / env
    cm_names: set = set()
    tpl = getattr(spec, "template", None)
    tpl_spec = getattr(tpl, "spec", None) if tpl else None
    if tpl_spec:
        for vol in (tpl_spec.volumes or []):
            if getattr(vol, "config_map", None):
                cm_names.add(vol.config_map.name)
        for c in (tpl_spec.containers or []):
            for ef in (c.env_from or []):
                if getattr(ef, "config_map_ref", None):
                    cm_names.add(ef.config_map_ref.name)
            for env in (c.env or []):
                vf = getattr(env, "value_from", None)
                if vf and getattr(vf, "config_map_key_ref", None):
                    cm_names.add(vf.config_map_key_ref.name)
    for cm_name in sorted(cm_names):
        cm_id = f"configmap/{cm_name}"
        nodes.append(K8sTopologyNode(id=cm_id, kind="ConfigMap", name=cm_name,
                                      namespace=namespace, status="unknown", detail=""))
        edges.append(K8sTopologyEdge(source=dep_id, target=cm_id, style="dashed"))

    # Services whose selector is a subset of the deployment's pod labels
    svc_nodes: list = []
    try:
        for svc in v1.list_namespaced_service(namespace=namespace).items:
            svc_sel = dict(getattr(svc.spec, "selector", None) or {}) if svc.spec else {}
            if not svc_sel:
                continue
            if all(selector.get(k) == v for k, v in svc_sel.items()):
                svc_id = f"service/{svc.metadata.name}"
                svc_type = (svc.spec.type if svc.spec else None) or "ClusterIP"
                svc_nodes.append(K8sTopologyNode(id=svc_id, kind="Service", name=svc.metadata.name,
                                                  namespace=namespace, status="healthy", detail=svc_type))
                for pod_node in pod_nodes:
                    edges.append(K8sTopologyEdge(source=svc_id, target=pod_node.id, style="solid"))
    except Exception:
        pass
    nodes.extend(svc_nodes)
    svc_names = {n.name for n in svc_nodes}

    # Ingresses routing to any of the matching services
    try:
        net = _get_networking_client(cluster_name)
        seen_ing: set = set()
        for ing in net.list_namespaced_ingress(namespace=namespace).items:
            if ing.metadata.name in seen_ing:
                continue
            refs = False
            for rule in (getattr(ing.spec, "rules", None) or []):
                http = getattr(rule, "http", None)
                for path in (getattr(http, "paths", None) or []):
                    svc_ref = getattr(getattr(path, "backend", None), "service", None)
                    if svc_ref and getattr(svc_ref, "name", None) in svc_names:
                        refs = True
                        break
                if refs:
                    break
            if not refs:
                db = getattr(ing.spec, "default_backend", None)
                db_svc = getattr(db, "service", None) if db else None
                if db_svc and getattr(db_svc, "name", None) in svc_names:
                    refs = True
            if refs:
                seen_ing.add(ing.metadata.name)
                hosts = [r.host for r in (getattr(ing.spec, "rules", None) or []) if getattr(r, "host", None)]
                ing_id = f"ingress/{ing.metadata.name}"
                nodes.append(K8sTopologyNode(id=ing_id, kind="Ingress", name=ing.metadata.name,
                                              namespace=namespace, status="healthy",
                                              detail=hosts[0] if hosts else ""))
                for svc_node in svc_nodes:
                    edges.append(K8sTopologyEdge(source=ing_id, target=svc_node.id, style="solid"))
    except Exception:
        pass

    return K8sDeploymentTopology(nodes=nodes, edges=edges)


def get_cluster_topology(
    cluster_name: Optional[str],
    namespace: str,
) -> K8sDeploymentTopology:
    """Return a namespace-wide topology: all workloads, services, ingresses, and shared config."""
    v1 = _get_client(cluster_name)
    apps = _get_apps_client(cluster_name)

    nodes: list = []
    edges: list = []

    # ── 1. Collect workloads (Deployment, StatefulSet, DaemonSet) ──────────────
    workload_selectors: dict[str, dict] = {}  # workload_id → label selector dict
    workload_pod_counts: dict[str, tuple[int, int]] = {}  # workload_id → (ready, total)

    def _workload_status(ready: int, desired: int) -> str:
        if desired == 0:
            return "unknown"
        return "healthy" if ready >= desired else "degraded"

    try:
        for dep in apps.list_namespaced_deployment(namespace=namespace).items:
            sel = dict(dep.spec.selector.match_labels or {}) if dep.spec and dep.spec.selector else {}
            wid = f"deployment/{dep.metadata.name}"
            r = getattr(dep.status, "ready_replicas", None) or 0
            d = getattr(dep.spec, "replicas", None) or 0
            nodes.append(K8sTopologyNode(id=wid, kind="Deployment", name=dep.metadata.name,
                                          namespace=namespace, status=_workload_status(r, d),
                                          detail=f"{r}/{d} ready"))
            workload_selectors[wid] = sel
            workload_pod_counts[wid] = (r, d)
    except Exception:
        pass

    try:
        for sts in apps.list_namespaced_stateful_set(namespace=namespace).items:
            sel = dict(sts.spec.selector.match_labels or {}) if sts.spec and sts.spec.selector else {}
            wid = f"statefulset/{sts.metadata.name}"
            r = getattr(sts.status, "ready_replicas", None) or 0
            d = getattr(sts.spec, "replicas", None) or 0
            nodes.append(K8sTopologyNode(id=wid, kind="StatefulSet", name=sts.metadata.name,
                                          namespace=namespace, status=_workload_status(r, d),
                                          detail=f"{r}/{d} ready"))
            workload_selectors[wid] = sel
    except Exception:
        pass

    try:
        for ds in apps.list_namespaced_daemon_set(namespace=namespace).items:
            sel = dict(ds.spec.selector.match_labels or {}) if ds.spec and ds.spec.selector else {}
            wid = f"daemonset/{ds.metadata.name}"
            desired = getattr(ds.status, "desired_number_scheduled", None) or 0
            ready = getattr(ds.status, "number_ready", None) or 0
            nodes.append(K8sTopologyNode(id=wid, kind="DaemonSet", name=ds.metadata.name,
                                          namespace=namespace, status=_workload_status(ready, desired),
                                          detail=f"{ready}/{desired} ready"))
            workload_selectors[wid] = sel
    except Exception:
        pass

    # ── 2. Pods: list once, match to workloads, add grouped pod nodes ──────────
    all_pod_labels: list[tuple[dict, str, str]] = []  # (labels, phase, pod_name)
    try:
        for p in v1.list_namespaced_pod(namespace=namespace).items:
            phase = (p.status.phase if p.status else None) or "Unknown"
            all_pod_labels.append((dict(p.metadata.labels or {}), phase, p.metadata.name))
    except Exception:
        pass

    for wid, sel in workload_selectors.items():
        if not sel:
            continue
        matched = [(phase, pname) for (labs, phase, pname) in all_pod_labels
                   if all(labs.get(k) == v for k, v in sel.items())]
        if not matched:
            continue
        total = len(matched)
        running = sum(1 for phase, _ in matched if phase == "Running")
        pod_id = f"pods/{wid}"
        pod_status = "healthy" if running == total else "degraded" if running == 0 else "pending"
        nodes.append(K8sTopologyNode(id=pod_id, kind="Pods", name=f"{running}/{total} running",
                                      namespace=namespace, status=pod_status, detail=wid.split("/")[1]))
        edges.append(K8sTopologyEdge(source=wid, target=pod_id, style="solid"))

    # ── 3. Services: match against workload selectors ──────────────────────────
    svc_to_workloads: dict[str, list[str]] = {}  # svc_id → [wid]
    try:
        for svc in v1.list_namespaced_service(namespace=namespace).items:
            svc_sel = dict(getattr(svc.spec, "selector", None) or {}) if svc.spec else {}
            if not svc_sel:
                continue
            matched_wids = [
                wid for wid, wsel in workload_selectors.items()
                if wsel and all(wsel.get(k) == v for k, v in svc_sel.items())
            ]
            if not matched_wids:
                continue
            svc_id = f"service/{svc.metadata.name}"
            svc_type = (svc.spec.type if svc.spec else None) or "ClusterIP"
            nodes.append(K8sTopologyNode(id=svc_id, kind="Service", name=svc.metadata.name,
                                          namespace=namespace, status="healthy", detail=svc_type))
            svc_to_workloads[svc_id] = matched_wids
            for wid in matched_wids:
                edges.append(K8sTopologyEdge(source=svc_id, target=wid, style="solid"))
    except Exception:
        pass

    # ── 4. Ingresses: match against services ──────────────────────────────────
    svc_names_in_topo = {n.name for n in nodes if n.kind == "Service"}
    try:
        net = _get_networking_client(cluster_name)
        for ing in net.list_namespaced_ingress(namespace=namespace).items:
            matched_svcs: list[str] = []
            for rule in (getattr(ing.spec, "rules", None) or []):
                http = getattr(rule, "http", None)
                for path in (getattr(http, "paths", None) or []):
                    svc_ref = getattr(getattr(path, "backend", None), "service", None)
                    if svc_ref and getattr(svc_ref, "name", None) in svc_names_in_topo:
                        matched_svcs.append(f"service/{svc_ref.name}")
            db = getattr(ing.spec, "default_backend", None)
            db_svc = getattr(db, "service", None) if db else None
            if db_svc and getattr(db_svc, "name", None) in svc_names_in_topo:
                matched_svcs.append(f"service/{db_svc.name}")
            if not matched_svcs:
                continue
            hosts = [r.host for r in (getattr(ing.spec, "rules", None) or []) if getattr(r, "host", None)]
            ing_id = f"ingress/{ing.metadata.name}"
            nodes.append(K8sTopologyNode(id=ing_id, kind="Ingress", name=ing.metadata.name,
                                          namespace=namespace, status="healthy",
                                          detail=hosts[0] if hosts else ""))
            for sid in set(matched_svcs):
                edges.append(K8sTopologyEdge(source=ing_id, target=sid, style="solid"))
    except Exception:
        pass

    # ── 5. Shared ConfigMaps referenced across workloads ──────────────────────
    cm_counts: dict[str, int] = {}
    try:
        for dep in apps.list_namespaced_deployment(namespace=namespace).items:
            tpl_spec = getattr(getattr(dep.spec, "template", None), "spec", None)
            if not tpl_spec:
                continue
            dep_cms: set[str] = set()
            for vol in (tpl_spec.volumes or []):
                if getattr(vol, "config_map", None):
                    dep_cms.add(vol.config_map.name)
            for c in (tpl_spec.containers or []):
                for ef in (c.env_from or []):
                    if getattr(ef, "config_map_ref", None):
                        dep_cms.add(ef.config_map_ref.name)
                for env in (c.env or []):
                    vf = getattr(env, "value_from", None)
                    if vf and getattr(vf, "config_map_key_ref", None):
                        dep_cms.add(vf.config_map_key_ref.name)
            for cm in dep_cms:
                cm_counts[cm] = cm_counts.get(cm, 0) + 1
    except Exception:
        pass

    for cm_name, ref_count in cm_counts.items():
        cm_id = f"configmap/{cm_name}"
        nodes.append(K8sTopologyNode(id=cm_id, kind="ConfigMap", name=cm_name,
                                      namespace=namespace, status="unknown",
                                      detail=f"used by {ref_count} workload{'s' if ref_count != 1 else ''}"))
        # Edge to every workload that references it (approximate via any deployment)
        try:
            for dep in apps.list_namespaced_deployment(namespace=namespace).items:
                tpl_spec = getattr(getattr(dep.spec, "template", None), "spec", None)
                if not tpl_spec:
                    continue
                dep_cms: set[str] = set()
                for vol in (tpl_spec.volumes or []):
                    if getattr(vol, "config_map", None):
                        dep_cms.add(vol.config_map.name)
                for c in (tpl_spec.containers or []):
                    for ef in (c.env_from or []):
                        if getattr(ef, "config_map_ref", None):
                            dep_cms.add(ef.config_map_ref.name)
                if cm_name in dep_cms:
                    wid = f"deployment/{dep.metadata.name}"
                    if any(n.id == wid for n in nodes):
                        edges.append(K8sTopologyEdge(source=wid, target=cm_id, style="dashed"))
        except Exception:
            pass

    return K8sDeploymentTopology(nodes=nodes, edges=edges)


# ─────────────────────────────────────────────────────────────────────────────
# Service describe
# ─────────────────────────────────────────────────────────────────────────────

def get_service_describe(
    cluster_name: Optional[str],
    namespace: str,
    svc_name: str,
) -> K8sServiceDescribe:
    """Rich service details: ports, endpoints, events."""
    try:
        v1 = _get_client(cluster_name)
        svc = v1.read_namespaced_service(name=svc_name, namespace=namespace)
        spec = svc.spec or {}
        status = svc.status or {}

        ports = []
        for p in (spec.ports or []):
            ports.append(K8sServicePort(
                name=p.name,
                port=p.port,
                protocol=p.protocol or "TCP",
                target_port=str(p.target_port) if p.target_port is not None else "",
                node_port=p.node_port,
            ))

        # Load balancer ingress IP
        lb_ip = None
        if status.load_balancer and status.load_balancer.ingress:
            first = status.load_balancer.ingress[0]
            lb_ip = first.ip or first.hostname

        # Endpoints
        endpoints: List[K8sEndpoint] = []
        try:
            ep = v1.read_namespaced_endpoints(name=svc_name, namespace=namespace)
            for subset in (ep.subsets or []):
                for addr in (subset.addresses or []):
                    for ep_port in (subset.ports or [None]):
                        endpoints.append(K8sEndpoint(
                            ip=addr.ip,
                            port=ep_port.port if ep_port else None,
                            node=addr.node_name,
                        ))
        except Exception:
            pass

        events = _fetch_namespaced_events(v1, namespace, svc_name)
        age = _humanize_age(svc.metadata.creation_timestamp) if svc.metadata.creation_timestamp else "—"

        return K8sServiceDescribe(
            name=svc_name,
            namespace=namespace,
            type=spec.type or "",
            cluster_ip=spec.cluster_ip,
            external_ips=list(spec.external_i_ps or []),
            load_balancer_ip=lb_ip,
            selector=dict(spec.selector or {}),
            labels=dict(svc.metadata.labels or {}),
            ports=ports,
            endpoints=endpoints,
            events=events,
            age=age,
        )
    except Exception as e:
        logger.warning("get_service_describe failed for %s: %s", svc_name, e)
        raise


# ─────────────────────────────────────────────────────────────────────────────
# Ingress describe
# ─────────────────────────────────────────────────────────────────────────────

def get_ingress_describe(
    cluster_name: Optional[str],
    namespace: str,
    ing_name: str,
) -> K8sIngressDescribe:
    """Rich ingress details: rules, TLS, load-balancer IPs, events."""
    try:
        v1 = _get_client(cluster_name)
        net = _get_networking_client(cluster_name)
        ing = net.read_namespaced_ingress(name=ing_name, namespace=namespace)
        spec = ing.spec or {}
        status = ing.status or {}

        # Ingress class
        ingress_class = spec.ingress_class_name
        if not ingress_class:
            annots = dict(ing.metadata.annotations or {})
            ingress_class = annots.get("kubernetes.io/ingress.class")

        # Rules
        rules: List[K8sIngressRule] = []
        for r in (spec.rules or []):
            paths = []
            if r.http:
                for p in (r.http.paths or []):
                    backend_svc = ""
                    backend_port = 0
                    if p.backend and p.backend.service:
                        backend_svc = p.backend.service.name or ""
                        if p.backend.service.port:
                            backend_port = p.backend.service.port.number or 0
                    paths.append({
                        "path": p.path or "/",
                        "path_type": p.path_type or "Prefix",
                        "backend_service": backend_svc,
                        "backend_port": backend_port,
                    })
            rules.append(K8sIngressRule(host=r.host, paths=paths))

        # TLS
        tls_entries: List[K8sTLSEntry] = []
        for t in (spec.tls or []):
            tls_entries.append(K8sTLSEntry(
                hosts=list(t.hosts or []),
                secret_name=t.secret_name,
            ))

        # LB IPs
        lb_ips = []
        if status.load_balancer and status.load_balancer.ingress:
            for lb in status.load_balancer.ingress:
                lb_ips.append(lb.ip or lb.hostname or "")

        # Strip last-applied from annotations
        raw_annots = dict(ing.metadata.annotations or {})
        raw_annots.pop("kubectl.kubernetes.io/last-applied-configuration", None)

        events = _fetch_namespaced_events(v1, namespace, ing_name)
        age = _humanize_age(ing.metadata.creation_timestamp) if ing.metadata.creation_timestamp else "—"

        return K8sIngressDescribe(
            name=ing_name,
            namespace=namespace,
            ingress_class=ingress_class,
            rules=rules,
            tls=tls_entries,
            load_balancer_ips=lb_ips,
            labels=dict(ing.metadata.labels or {}),
            annotations=raw_annots,
            events=events,
            age=age,
        )
    except Exception as e:
        logger.warning("get_ingress_describe failed for %s: %s", ing_name, e)
        raise


# ─────────────────────────────────────────────────────────────────────────────
# Generic YAML get / patch
# ─────────────────────────────────────────────────────────────────────────────

def _k8s_obj_to_yaml(k8s_obj) -> str:
    """Serialize a kubernetes client object to YAML string (camelCase keys)."""
    raw = client.ApiClient().sanitize_for_serialization(k8s_obj)
    return yaml.dump(raw, default_flow_style=False, sort_keys=False, allow_unicode=True)


def get_resource_yaml(
    cluster_name: Optional[str],
    namespace: str,
    name: str,
    resource_type: str,
) -> K8sResourceYaml:
    """Return the YAML representation of any namespaced Kubernetes resource."""
    v1 = _get_client(cluster_name)
    apps = _get_apps_client(cluster_name)
    net = _get_networking_client(cluster_name)

    dispatch = {
        "pod": lambda: v1.read_namespaced_pod(name=name, namespace=namespace),
        "deployment": lambda: apps.read_namespaced_deployment(name=name, namespace=namespace),
        "service": lambda: v1.read_namespaced_service(name=name, namespace=namespace),
        "ingress": lambda: net.read_namespaced_ingress(name=name, namespace=namespace),
        "configmap": lambda: v1.read_namespaced_config_map(name=name, namespace=namespace),
    }
    if resource_type not in dispatch:
        raise ValueError(f"Unknown resource type: {resource_type}")

    try:
        obj = dispatch[resource_type]()
        return K8sResourceYaml(
            name=name,
            namespace=namespace,
            resource_type=resource_type,
            yaml_content=_k8s_obj_to_yaml(obj),
        )
    except ApiException as e:
        logger.warning("get_resource_yaml failed for %s/%s: %s", resource_type, name, e)
        raise


def patch_resource_yaml(
    cluster_name: Optional[str],
    namespace: str,
    name: str,
    resource_type: str,
    yaml_content: str,
) -> K8sResourceYaml:
    """Apply an edited YAML back to the cluster (server-side merge patch)."""
    try:
        body = yaml.safe_load(yaml_content)
    except yaml.YAMLError as e:
        raise ValueError(f"Invalid YAML: {e}") from e

    if resource_type == "pod":
        raise ValueError(
            "Pods are immutable once running — edit the parent Deployment (or StatefulSet) instead."
        )

    v1 = _get_client(cluster_name)
    apps = _get_apps_client(cluster_name)
    net = _get_networking_client(cluster_name)

    dispatch = {
        "deployment": lambda: apps.patch_namespaced_deployment(name=name, namespace=namespace, body=body),
        "service": lambda: v1.patch_namespaced_service(name=name, namespace=namespace, body=body),
        "ingress": lambda: net.patch_namespaced_ingress(name=name, namespace=namespace, body=body),
        "configmap": lambda: v1.patch_namespaced_config_map(name=name, namespace=namespace, body=body),
    }
    if resource_type not in dispatch:
        raise ValueError(f"Patching not supported for resource type: {resource_type}")

    try:
        updated = dispatch[resource_type]()
        return K8sResourceYaml(
            name=name,
            namespace=namespace,
            resource_type=resource_type,
            yaml_content=_k8s_obj_to_yaml(updated),
        )
    except ApiException as e:
        logger.warning("patch_resource_yaml failed for %s/%s: %s", resource_type, name, e)
        raise


# ─────────────────────────────────────────────────────────────────────────────
# Pod delete
# ─────────────────────────────────────────────────────────────────────────────

def delete_pod(
    cluster_name: Optional[str],
    namespace: str,
    pod_name: str,
) -> bool:
    """Delete a pod (force, grace period = 0). Returns True on success."""
    v1 = _get_client(cluster_name)
    v1.delete_namespaced_pod(
        name=pod_name,
        namespace=namespace,
        body=client.V1DeleteOptions(grace_period_seconds=0),
    )
    return True


# ─────────────────────────────────────────────────────────────────────────────
# Exec helper (used by WebSocket route — not called via asyncio.to_thread)
# ─────────────────────────────────────────────────────────────────────────────

def get_exec_api_client(
    cluster_name: Optional[str],
) -> tuple:
    """Return (CoreV1Api, ApiClient) for exec stream — caller owns lifecycle."""
    api_client = client.ApiClient(_client_configuration(cluster_name))
    return client.CoreV1Api(api_client), api_client
