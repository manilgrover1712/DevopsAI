import asyncio
import logging

from fastapi import APIRouter, Depends, Query, WebSocket, WebSocketDisconnect, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from typing import Optional, List
from app.db.session import get_db
from app.models.user import User
from app.models.incident import Incident, IncidentSeverity, IncidentStatus
from app.core.security import decode_access_token
from app.schemas.kubernetes import (
    K8sClustersResponse,
    K8sNamespace,
    K8sPodsResponse,
    K8sPodLogs,
    K8sScanResult,
    K8sDeployment,
    K8sService,
    K8sStatefulSet,
    K8sDaemonSet,
    K8sIngress,
    K8sNamespaceOverview,
    K8sDashboardSummary,
    K8sPodDescribe,
    K8sNode,
    K8sClusterResources,
    K8sNodeDescribe,
    K8sConfigMap,
    K8sConfigMapDescribe,
    K8sDeploymentDescribe,
    K8sDeploymentTopology,
    K8sServiceDescribe,
    K8sIngressDescribe,
    K8sResourceYaml,
    K8sYamlPatchRequest,
    K8sDeleteResponse,
)
from app.core.deps import get_current_user, require_feature
from kubernetes.client.rest import ApiException
from app.services.k8s_service import (
    detect_clusters,
    list_namespaces,
    list_pods,
    get_pod_logs,
    get_pod_describe,
    find_failing_pods,
    list_deployments,
    list_services,
    list_statefulsets,
    list_daemonsets,
    list_ingresses,
    get_namespace_overview,
    get_k8s_dashboard_summary,
    list_nodes,
    get_cluster_resources,
    get_node_describe,
    list_configmaps,
    get_configmap_describe,
    get_deployment_describe,
    get_deployment_topology,
    get_cluster_topology,
    get_service_describe,
    get_ingress_describe,
    get_resource_yaml,
    patch_resource_yaml,
    delete_pod,
    get_exec_api_client,
)

router = APIRouter(prefix="/k8s", tags=["Kubernetes"])


@router.get("/clusters", response_model=K8sClustersResponse)
async def get_clusters(current_user: User = Depends(require_feature("kubernetes"))):
    """Detect available Kubernetes clusters from kubeconfig."""
    clusters, current_context = await asyncio.to_thread(detect_clusters)
    return K8sClustersResponse(clusters=clusters, current_context=current_context)


@router.get("/namespaces", response_model=List[K8sNamespace])
async def get_namespaces(
    cluster: Optional[str] = Query(None, description="Cluster context name"),
    current_user: User = Depends(require_feature("kubernetes")),
):
    """List namespaces in a cluster."""
    return await asyncio.to_thread(list_namespaces, cluster)


@router.get("/pods", response_model=K8sPodsResponse)
async def get_pods(
    cluster: Optional[str] = Query(None),
    namespace: str = Query("default"),
    current_user: User = Depends(require_feature("kubernetes")),
):
    """List pods in a namespace with health status."""
    pods = await asyncio.to_thread(list_pods, cluster, namespace)
    healthy = sum(1 for p in pods if p.is_healthy)
    return K8sPodsResponse(
        cluster=cluster or "current",
        namespace=namespace,
        pods=pods,
        total=len(pods),
        healthy=healthy,
        unhealthy=len(pods) - healthy,
    )


@router.get("/pods/{pod_name}/describe", response_model=K8sPodDescribe)
async def describe_pod(
    pod_name: str,
    cluster: Optional[str] = Query(None),
    namespace: str = Query("default"),
    current_user: User = Depends(require_feature("kubernetes")),
):
    """Fetch pod conditions, events, and resource requests/limits."""
    return await asyncio.to_thread(get_pod_describe, cluster, namespace, pod_name)


@router.get("/pods/{pod_name}/logs", response_model=K8sPodLogs)
async def get_logs(
    pod_name: str,
    cluster: Optional[str] = Query(None),
    namespace: str = Query("default"),
    container: Optional[str] = Query(None),
    tail: int = Query(200),
    current_user: User = Depends(require_feature("kubernetes")),
):
    """Fetch logs for a specific pod."""
    return await asyncio.to_thread(get_pod_logs, cluster, namespace, pod_name, container, tail)


@router.get("/overview", response_model=K8sNamespaceOverview)
async def get_overview(
    cluster: Optional[str] = Query(None, description="Kubeconfig context name"),
    namespace: str = Query("default"),
    current_user: User = Depends(require_feature("kubernetes")),
):
    return await asyncio.to_thread(get_namespace_overview, cluster, namespace)


@router.get("/dashboard-summary", response_model=K8sDashboardSummary)
async def k8s_dashboard_summary(current_user: User = Depends(require_feature("kubernetes"))):
    return await asyncio.to_thread(get_k8s_dashboard_summary)


@router.get("/deployments", response_model=List[K8sDeployment])
async def get_deployments(
    cluster: Optional[str] = Query(None),
    namespace: str = Query("default"),
    current_user: User = Depends(require_feature("kubernetes")),
):
    return await asyncio.to_thread(list_deployments, cluster, namespace)


@router.get("/services", response_model=List[K8sService])
async def get_services(
    cluster: Optional[str] = Query(None),
    namespace: str = Query("default"),
    current_user: User = Depends(require_feature("kubernetes")),
):
    return await asyncio.to_thread(list_services, cluster, namespace)


@router.get("/statefulsets", response_model=List[K8sStatefulSet])
async def get_statefulsets(
    cluster: Optional[str] = Query(None),
    namespace: str = Query("default"),
    current_user: User = Depends(require_feature("kubernetes")),
):
    return await asyncio.to_thread(list_statefulsets, cluster, namespace)


@router.get("/daemonsets", response_model=List[K8sDaemonSet])
async def get_daemonsets(
    cluster: Optional[str] = Query(None),
    namespace: str = Query("default"),
    current_user: User = Depends(require_feature("kubernetes")),
):
    return await asyncio.to_thread(list_daemonsets, cluster, namespace)


@router.get("/ingresses", response_model=List[K8sIngress])
async def get_ingresses(
    cluster: Optional[str] = Query(None),
    namespace: str = Query("default"),
    current_user: User = Depends(require_feature("kubernetes")),
):
    return await asyncio.to_thread(list_ingresses, cluster, namespace)


@router.post("/scan", response_model=K8sScanResult)
async def scan_and_create_incidents(
    cluster: Optional[str] = Query(None),
    namespace: str = Query("default"),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_feature("kubernetes")),
):
    """Scan for failing pods and auto-create enriched incidents with events, conditions, and resource data."""
    failing = await asyncio.to_thread(find_failing_pods, cluster, namespace)
    incidents_created = 0

    for pod in failing:
        # Avoid duplicate open incidents for the same pod
        existing = await db.execute(
            select(Incident).where(
                Incident.title.contains(pod.name),
                Incident.status != IncidentStatus.RESOLVED,
            )
        )
        if existing.scalar_one_or_none():
            continue

        # Fetch enriched describe data (conditions, events, resources) and logs in parallel
        describe_data, log_data = await asyncio.gather(
            asyncio.to_thread(get_pod_describe, cluster, namespace, pod.name),
            asyncio.to_thread(get_pod_logs, cluster, namespace, pod.name),
        )
        log_snippet = log_data.logs[-2000:] if len(log_data.logs) > 2000 else log_data.logs

        # Determine severity based on status
        if pod.status in ("CrashLoopBackOff", "OOMKilled"):
            severity = IncidentSeverity.CRITICAL
        elif pod.status in ("Error", "Failed", "ImagePullBackOff"):
            severity = IncidentSeverity.HIGH
        else:
            severity = IncidentSeverity.MEDIUM

        # Build container status section
        container_lines = []
        for c in pod.containers:
            line = f"  - {c.name}: state={c.state}, restarts={c.restart_count}"
            if c.reason:
                line += f", reason={c.reason}"
            if c.message:
                line += f", message={c.message[:200]}"
            container_lines.append(line)

        # Build resource requests/limits section from describe
        resource_lines = []
        for cr in describe_data.containers:
            req_cpu = cr.requests.get("cpu", "—")
            req_mem = cr.requests.get("memory", "—")
            lim_cpu = cr.limits.get("cpu", "—")
            lim_mem = cr.limits.get("memory", "—")
            resource_lines.append(
                f"  - {cr.name}: CPU {req_cpu}/{lim_cpu}, Memory {req_mem}/{lim_mem}"
            )

        # Build conditions section
        condition_lines = []
        for cond in describe_data.conditions:
            flag = "✓" if cond.status == "True" else "✗"
            line = f"  {flag} {cond.type}: {cond.status}"
            if cond.reason:
                line += f" ({cond.reason})"
            if cond.message and cond.status != "True":
                line += f" — {cond.message[:200]}"
            condition_lines.append(line)

        # Build events section — Warning events first
        warning_events = [e for e in describe_data.events if e.type == "Warning"]
        normal_events = [e for e in describe_data.events if e.type != "Warning"]
        event_lines = []
        for e in (warning_events + normal_events)[:10]:
            ts = f" @ {e.last_time[:19].replace('T', ' ')}" if e.last_time else ""
            event_lines.append(
                f"  [{e.type}] {e.reason or '—'} (×{e.count}){ts}: {(e.message or '')[:200]}"
            )

        title = f"[K8s] Pod {pod.name} — {pod.status}"
        sections = [
            "## Pod Info",
            f"- Cluster: {cluster or 'current'}",
            f"- Namespace: {namespace}",
            f"- Pod: {pod.name}",
            f"- Status: {pod.status}",
            f"- Phase: {pod.phase}",
            f"- Ready: {pod.ready}",
            f"- Restarts: {pod.restarts}",
            f"- Node: {pod.node or 'N/A'}",
            f"- IP: {pod.ip or 'N/A'}",
            "",
            "## Container Status",
        ]
        sections += container_lines if container_lines else ["  (no container data)"]
        sections += ["", "## Resource Requests / Limits"]
        sections += resource_lines if resource_lines else ["  (no resource data)"]
        sections += ["", "## Pod Conditions"]
        sections += condition_lines if condition_lines else ["  (no conditions data)"]
        sections += ["", "## Recent Events"]
        sections += event_lines if event_lines else ["  (no events recorded)"]
        sections += ["", "## Recent Logs", "```", log_snippet, "```"]
        description = "\n".join(sections)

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


@router.get("/nodes", response_model=List[K8sNode])
async def get_nodes(
    cluster: Optional[str] = Query(None),
    current_user: User = Depends(require_feature("kubernetes")),
):
    """List all nodes in the cluster with capacity and allocatable resources."""
    return await asyncio.to_thread(list_nodes, cluster)


@router.get("/cluster-resources", response_model=K8sClusterResources)
async def cluster_resources(
    cluster: Optional[str] = Query(None),
    current_user: User = Depends(require_feature("kubernetes")),
):
    """Return cluster-wide resource capacity, allocatable, requested, limits, and optional metrics-server usage."""
    return await asyncio.to_thread(get_cluster_resources, cluster)


@router.get("/nodes/{node_name}/describe", response_model=K8sNodeDescribe)
async def describe_node(
    node_name: str,
    cluster: Optional[str] = Query(None),
    current_user: User = Depends(require_feature("kubernetes")),
):
    """Fetch full node detail: conditions, cluster-scoped events, pods scheduled on the node, and resource allocation."""
    return await asyncio.to_thread(get_node_describe, cluster, node_name)


# ─────────────────────────────────────────────────────────────────────────────
# ConfigMap routes
# ─────────────────────────────────────────────────────────────────────────────

@router.get("/configmaps", response_model=List[K8sConfigMap])
async def get_configmaps(
    cluster: Optional[str] = Query(None),
    namespace: str = Query("default"),
    current_user: User = Depends(require_feature("kubernetes")),
):
    """List ConfigMaps in a namespace."""
    return await asyncio.to_thread(list_configmaps, cluster, namespace)


@router.get("/configmaps/{cm_name}/describe", response_model=K8sConfigMapDescribe)
async def describe_configmap(
    cm_name: str,
    cluster: Optional[str] = Query(None),
    namespace: str = Query("default"),
    current_user: User = Depends(require_feature("kubernetes")),
):
    """Fetch full ConfigMap details including data and events."""
    return await asyncio.to_thread(get_configmap_describe, cluster, namespace, cm_name)


# ─────────────────────────────────────────────────────────────────────────────
# Deployment describe
# ─────────────────────────────────────────────────────────────────────────────

@router.get("/deployments/{dep_name}/describe", response_model=K8sDeploymentDescribe)
async def describe_deployment(
    dep_name: str,
    cluster: Optional[str] = Query(None),
    namespace: str = Query("default"),
    current_user: User = Depends(require_feature("kubernetes")),
):
    """Fetch full deployment details: replicas, pods, conditions, events."""
    return await asyncio.to_thread(get_deployment_describe, cluster, namespace, dep_name)


# ─────────────────────────────────────────────────────────────────────────────
# Deployment topology
# ─────────────────────────────────────────────────────────────────────────────

@router.get("/deployments/{dep_name}/topology", response_model=K8sDeploymentTopology)
async def deployment_topology(
    dep_name: str,
    cluster: Optional[str] = Query(None),
    namespace: str = Query("default"),
    current_user: User = Depends(require_feature("kubernetes")),
):
    """Return topology nodes + edges for a deployment: Pods, Services, ConfigMaps, Ingresses."""
    return await asyncio.to_thread(get_deployment_topology, cluster, namespace, dep_name)


@router.get("/topology", response_model=K8sDeploymentTopology)
async def cluster_topology(
    cluster: Optional[str] = Query(None),
    namespace: str = Query("default"),
    current_user: User = Depends(require_feature("kubernetes")),
):
    """Return namespace-wide topology: all workloads, services, ingresses, shared configmaps."""
    return await asyncio.to_thread(get_cluster_topology, cluster, namespace)


# ─────────────────────────────────────────────────────────────────────────────
# Service describe
# ─────────────────────────────────────────────────────────────────────────────

@router.get("/services/{svc_name}/describe", response_model=K8sServiceDescribe)
async def describe_service(
    svc_name: str,
    cluster: Optional[str] = Query(None),
    namespace: str = Query("default"),
    current_user: User = Depends(require_feature("kubernetes")),
):
    """Fetch full service details: ports, endpoints, events."""
    return await asyncio.to_thread(get_service_describe, cluster, namespace, svc_name)


# ─────────────────────────────────────────────────────────────────────────────
# Ingress describe
# ─────────────────────────────────────────────────────────────────────────────

@router.get("/ingresses/{ing_name}/describe", response_model=K8sIngressDescribe)
async def describe_ingress(
    ing_name: str,
    cluster: Optional[str] = Query(None),
    namespace: str = Query("default"),
    current_user: User = Depends(require_feature("kubernetes")),
):
    """Fetch full ingress details: rules, TLS, load-balancer IPs, events."""
    return await asyncio.to_thread(get_ingress_describe, cluster, namespace, ing_name)


# ─────────────────────────────────────────────────────────────────────────────
# Generic YAML get / patch
# ─────────────────────────────────────────────────────────────────────────────

@router.get("/resources/{resource_type}/{name}/yaml", response_model=K8sResourceYaml)
async def get_yaml(
    resource_type: str,
    name: str,
    cluster: Optional[str] = Query(None),
    namespace: str = Query("default"),
    current_user: User = Depends(require_feature("kubernetes")),
):
    """Return the YAML representation of a Kubernetes resource."""
    try:
        return await asyncio.to_thread(get_resource_yaml, cluster, namespace, name, resource_type)
    except ValueError as e:
        raise HTTPException(status_code=422, detail=str(e))
    except ApiException as e:
        raise HTTPException(status_code=e.status, detail=e.reason)


@router.put("/resources/{resource_type}/{name}/yaml", response_model=K8sResourceYaml)
async def put_yaml(
    resource_type: str,
    name: str,
    body: K8sYamlPatchRequest,
    cluster: Optional[str] = Query(None),
    namespace: str = Query("default"),
    current_user: User = Depends(require_feature("kubernetes")),
):
    """Apply an edited YAML back to the cluster."""
    try:
        return await asyncio.to_thread(
            patch_resource_yaml, cluster, namespace, name, resource_type, body.yaml_content
        )
    except ValueError as e:
        raise HTTPException(status_code=422, detail=str(e))
    except ApiException as e:
        raise HTTPException(status_code=e.status, detail=e.reason)


# ─────────────────────────────────────────────────────────────────────────────
# Pod delete
# ─────────────────────────────────────────────────────────────────────────────

@router.delete("/pods/{pod_name}", response_model=K8sDeleteResponse)
async def delete_pod_route(
    pod_name: str,
    cluster: Optional[str] = Query(None),
    namespace: str = Query("default"),
    current_user: User = Depends(require_feature("kubernetes")),
):
    """Delete a pod (force, grace period = 0)."""
    try:
        await asyncio.to_thread(delete_pod, cluster, namespace, pod_name)
        return K8sDeleteResponse(
            name=pod_name,
            namespace=namespace,
            deleted=True,
            message=f"Pod '{pod_name}' deleted successfully",
        )
    except ApiException as e:
        raise HTTPException(status_code=e.status, detail=e.reason)


# ─────────────────────────────────────────────────────────────────────────────
# Pod shell — WebSocket exec
# ─────────────────────────────────────────────────────────────────────────────

@router.websocket("/pods/{pod_name}/exec")
async def pod_exec_ws(
    websocket: WebSocket,
    pod_name: str,
    namespace: str = Query("default"),
    cluster: Optional[str] = Query(None),
    container: Optional[str] = Query(None),
    token: str = Query(...),
):
    """WebSocket endpoint that bridges a browser xterm session to a pod exec stream."""
    # 1. Authenticate via JWT query param (HTTP headers not available in WebSocket handshake).
    #    Accept first so the browser receives a readable error instead of a bare close code.
    await websocket.accept()
    payload = decode_access_token(token)
    if payload is None:
        await websocket.send_text("\r\n\x1b[31mAuthentication failed — please refresh and sign in again.\x1b[0m\r\n")
        await websocket.close(code=4001, reason="auth_failed")
        return

    # 2. Build k8s client and pre-check the pod is Running.
    _log = logging.getLogger("opspilot")
    try:
        v1, api_client_obj = get_exec_api_client(cluster)
    except Exception as e:
        _log.error("pod_exec_ws: failed to build k8s client: %s", e, exc_info=True)
        await websocket.send_text(f"\r\n\x1b[31mCould not connect to cluster: {e}\x1b[0m\r\n")
        await websocket.close(code=4002, reason="client_init_failed")
        return

    try:
        pod = await asyncio.to_thread(v1.read_namespaced_pod, pod_name, namespace)
        phase = (pod.status.phase if pod.status else None) or "Unknown"
        if phase != "Running":
            await websocket.send_text(
                f"\r\n\x1b[33mPod is {phase} — a shell needs a Running container.\x1b[0m\r\n"
            )
            await websocket.close(code=4002, reason="pod_not_running")
            return
        target_container = container or (pod.spec.containers[0].name if pod.spec and pod.spec.containers else "")
    except ApiException as e:
        await websocket.send_text(f"\r\n\x1b[31mError: {e.reason}\x1b[0m\r\n")
        await websocket.close(code=4002, reason="pod_lookup_failed")
        return
    except Exception as e:
        _log.error("pod_exec_ws: pod lookup failed: %s", e, exc_info=True)
        await websocket.send_text(f"\r\n\x1b[31mPod lookup failed: {e}\x1b[0m\r\n")
        await websocket.close(code=4002, reason="pod_lookup_failed")
        return

    # 3. Open k8s exec stream (blocking handshake — keep it off the event loop)
    try:
        from kubernetes.stream import stream as k8s_stream
        resp = await asyncio.to_thread(
            lambda: k8s_stream(
                v1.connect_get_namespaced_pod_exec,
                pod_name,
                namespace,
                container=target_container,
                command=["/bin/sh"],
                stderr=True,
                stdin=True,
                stdout=True,
                tty=True,
                _preload_content=False,   # returns WSClient (non-blocking mode)
            )
        )
    except ApiException as e:
        _log.error("pod_exec_ws: exec ApiException: %s", e.reason, exc_info=True)
        await websocket.send_text(f"\r\n\x1b[31mExec error: {e.reason}\x1b[0m\r\n")
        await websocket.close(code=4002)
        return
    except Exception as e:
        _log.error("pod_exec_ws: exec failed: %s", e, exc_info=True)
        await websocket.send_text(f"\r\n\x1b[31mExec failed: {e}\x1b[0m\r\n")
        await websocket.close(code=4003)
        return

    # 4. Bridge: k8s stdout/stderr → browser, browser keystrokes → k8s stdin
    loop = asyncio.get_event_loop()

    async def k8s_to_browser():
        """Read from the pod and forward to the browser."""
        try:
            while resp.is_open():
                data = await loop.run_in_executor(None, lambda: resp.read_stdout(timeout=0.05))
                if data:
                    await websocket.send_text(data)
                stderr = await loop.run_in_executor(None, lambda: resp.read_stderr(timeout=0.01))
                if stderr:
                    await websocket.send_text(stderr)
            # Stream ended — surface the k8s error channel (e.g. "/bin/sh not found" in distroless images)
            try:
                import json
                from kubernetes.stream.ws_client import ERROR_CHANNEL
                err = resp.read_channel(ERROR_CHANNEL, timeout=0.2)
                if err:
                    status = json.loads(err)
                    if status.get("status") == "Failure":
                        await websocket.send_text(f"\r\n\x1b[31m{status.get('message', 'exec failed')}\x1b[0m\r\n")
            except Exception:
                pass
        except Exception:
            pass

    async def browser_to_k8s():
        """Read keystrokes from the browser and forward to the pod stdin."""
        try:
            while True:
                data = await websocket.receive_text()
                resp.write_stdin(data)
        except WebSocketDisconnect:
            pass
        except Exception:
            pass

    try:
        # End the session as soon as either side finishes (shell exit or browser disconnect)
        tasks = [asyncio.create_task(k8s_to_browser()), asyncio.create_task(browser_to_k8s())]
        _, pending = await asyncio.wait(tasks, return_when=asyncio.FIRST_COMPLETED)
        for t in pending:
            t.cancel()
    except Exception:
        pass
    finally:
        try:
            resp.close()
        except Exception:
            pass
        try:
            # Clean close so the frontend can distinguish a natural shell exit.
            await websocket.close(code=1000)
        except Exception:
            pass
        try:
            api_client_obj.rest_client.pool_manager.clear()
        except Exception:
            pass
