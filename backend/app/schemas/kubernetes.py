from pydantic import BaseModel
from typing import List, Optional
from datetime import datetime


class K8sCluster(BaseModel):
    name: str  # friendly display name
    context: str  # kubeconfig context (used for API calls)
    server: Optional[str] = None
    is_current: bool = False
    provider: str = "generic"  # "eks" | "aks" | "gke" | "generic"


class K8sNamespace(BaseModel):
    name: str
    status: str


class K8sContainerStatus(BaseModel):
    name: str
    ready: bool
    restart_count: int
    state: str  # running, waiting, terminated
    reason: Optional[str] = None
    message: Optional[str] = None


class K8sPod(BaseModel):
    name: str
    namespace: str
    status: str  # Running, Pending, Failed, CrashLoopBackOff, etc.
    phase: str
    ready: str  # e.g. "1/1", "0/1"
    restarts: int
    age: str
    node: Optional[str] = None
    ip: Optional[str] = None
    containers: List[K8sContainerStatus] = []
    is_healthy: bool = True


class K8sPodLogs(BaseModel):
    pod_name: str
    namespace: str
    container: Optional[str] = None
    logs: str


class K8sClustersResponse(BaseModel):
    clusters: List[K8sCluster]
    current_context: Optional[str] = None


class K8sPodsResponse(BaseModel):
    cluster: str
    namespace: str
    pods: List[K8sPod]
    total: int
    healthy: int
    unhealthy: int


class K8sScanResult(BaseModel):
    cluster: str
    namespace: str
    failing_pods: List[K8sPod]
    incidents_created: int


class K8sDeployment(BaseModel):
    name: str
    namespace: str
    ready: str
    replicas: int
    available: int
    age: str
    status: str


class K8sService(BaseModel):
    name: str
    namespace: str
    type: str
    cluster_ip: Optional[str] = None
    ports: str
    age: str


class K8sStatefulSet(BaseModel):
    name: str
    namespace: str
    ready: str
    replicas: int
    age: str
    status: str


class K8sDaemonSet(BaseModel):
    name: str
    namespace: str
    ready: str
    desired: int
    age: str
    status: str


class K8sIngress(BaseModel):
    name: str
    namespace: str
    hosts: str
    age: str
    status: str


class K8sNamespaceOverview(BaseModel):
    cluster: str
    cluster_display_name: str
    namespace: str
    pods_total: int = 0
    pods_healthy: int = 0
    pods_unhealthy: int = 0
    deployments: int = 0
    services: int = 0
    statefulsets: int = 0
    daemonsets: int = 0
    ingresses: int = 0
    # Set when the cluster API call fails (auth error, network unreachable, etc.)
    error: Optional[str] = None
    error_type: Optional[str] = None  # "auth" | "network" | "unknown"


class K8sClusterDashboardItem(BaseModel):
    name: str
    context: str
    is_current: bool = False
    namespaces: int = 0
    pods_total: int = 0
    pods_unhealthy: int = 0
    deployments: int = 0
    services: int = 0
    connected: bool = True
    error: Optional[str] = None


class K8sDashboardSummary(BaseModel):
    clusters: List[K8sClusterDashboardItem] = []
    total_clusters: int = 0
    total_pods: int = 0
    total_unhealthy_pods: int = 0


class K8sPodCondition(BaseModel):
    type: str
    status: str
    reason: Optional[str] = None
    message: Optional[str] = None
    last_transition: Optional[str] = None


class K8sEvent(BaseModel):
    type: str  # "Normal" or "Warning"
    reason: Optional[str] = None
    message: Optional[str] = None
    count: int = 1
    last_time: Optional[str] = None


class K8sContainerResources(BaseModel):
    name: str
    image: Optional[str] = None
    requests: dict = {}
    limits: dict = {}


class K8sPodDescribe(BaseModel):
    name: str
    namespace: str
    node: Optional[str] = None
    node_selector: dict = {}
    conditions: List[K8sPodCondition] = []
    containers: List[K8sContainerResources] = []
    events: List[K8sEvent] = []


class K8sNode(BaseModel):
    name: str
    status: str                    # "Ready" | "NotReady"
    roles: List[str]               # ["control-plane"] | ["worker"]
    cpu_capacity: str
    memory_capacity: str
    cpu_allocatable: str
    memory_allocatable: str
    pods_allocatable: int
    k8s_version: str
    os_image: str
    age: str
    internal_ip: Optional[str] = None


class K8sNodeTaint(BaseModel):
    key: str
    value: Optional[str] = None
    effect: str     # "NoSchedule" | "PreferNoSchedule" | "NoExecute"


class K8sNodeCondition(BaseModel):
    type: str           # Ready, MemoryPressure, DiskPressure, PIDPressure, NetworkUnavailable
    status: str         # "True" | "False" | "Unknown"
    reason: Optional[str] = None
    message: Optional[str] = None
    last_transition: Optional[str] = None


class K8sNodePod(BaseModel):
    name: str
    namespace: str
    status: str
    ready: str          # e.g. "1/1"
    restarts: int
    cpu_requested: Optional[str] = None    # formatted, e.g. "250m"
    memory_requested: Optional[str] = None # formatted, e.g. "512 MiB"
    age: str


class K8sNodeDescribe(BaseModel):
    name: str
    status: str
    roles: List[str]
    internal_ip: Optional[str] = None
    external_ip: Optional[str] = None
    # capacity (raw hardware)
    cpu_capacity: str
    memory_capacity: str
    pods_capacity: int
    # allocatable (schedulable)
    cpu_allocatable: str
    memory_allocatable: str
    pods_allocatable: int
    # requested by pods on this node (computed sums)
    cpu_requested_m: int
    memory_requested_bytes: int
    cpu_requested_display: str
    memory_requested_display: str
    cpu_request_pct: float          # requested / allocatable × 100, capped at 100
    memory_request_pct: float
    # optional metrics-server usage
    cpu_used_m: Optional[int] = None
    memory_used_bytes: Optional[int] = None
    cpu_used_display: Optional[str] = None
    memory_used_display: Optional[str] = None
    # extended node info
    k8s_version: str
    os_image: str
    kernel_version: Optional[str] = None
    container_runtime: Optional[str] = None
    architecture: Optional[str] = None
    age: str
    # detail collections
    conditions: List[K8sNodeCondition] = []
    events: List[K8sEvent] = []
    pods: List[K8sNodePod] = []
    pods_running: int = 0
    pods_total: int = 0
    # Cloud metadata extracted from node labels
    instance_type: Optional[str] = None
    node_group: Optional[str] = None
    taints: List[K8sNodeTaint] = []
    # Formatted allocatable display strings
    cpu_allocatable_display: str = ""
    memory_allocatable_display: str = ""


class K8sClusterResources(BaseModel):
    nodes_total: int
    nodes_ready: int
    # millicores
    cpu_capacity_m: int
    cpu_allocatable_m: int
    cpu_requested_m: int
    cpu_limits_m: int
    cpu_used_m: Optional[int] = None           # None when metrics-server absent
    # bytes
    memory_capacity_bytes: int
    memory_allocatable_bytes: int
    memory_requested_bytes: int
    memory_limits_bytes: int
    memory_used_bytes: Optional[int] = None    # None when metrics-server absent
    # counts
    pods_allocatable: int
    pods_running: int
    # percentages: requested / allocatable * 100, capped at 100
    cpu_request_pct: float
    memory_request_pct: float
    # human-readable display strings
    cpu_allocatable_display: str     # e.g. "15.6 cores"
    memory_allocatable_display: str  # e.g. "62.5 GiB"
    cpu_requested_display: str       # e.g. "8.2 cores"
    memory_requested_display: str    # e.g. "24.1 GiB"
    cpu_used_display: Optional[str] = None
    memory_used_display: Optional[str] = None


# ─────────────────────────────────────────────────────────────────────────────
# ConfigMap schemas
# ─────────────────────────────────────────────────────────────────────────────

class K8sConfigMap(BaseModel):
    name: str
    namespace: str
    data_keys: List[str] = []
    age: str


class K8sConfigMapDescribe(BaseModel):
    name: str
    namespace: str
    labels: dict = {}
    annotations: dict = {}
    data: dict = {}         # key→value; binary keys get value "[binary data]"
    events: List[K8sEvent] = []
    age: str


# ─────────────────────────────────────────────────────────────────────────────
# Deployment describe schema
# ─────────────────────────────────────────────────────────────────────────────

class K8sDeploymentDescribe(BaseModel):
    name: str
    namespace: str
    replicas: int = 0
    ready_replicas: int = 0
    available_replicas: int = 0
    updated_replicas: int = 0
    strategy: str = ""
    max_surge: Optional[str] = None
    max_unavailable: Optional[str] = None
    selector: dict = {}
    labels: dict = {}
    conditions: List[K8sPodCondition] = []
    events: List[K8sEvent] = []
    pods: List[K8sNodePod] = []
    age: str = ""


# ─────────────────────────────────────────────────────────────────────────────
# Service describe schemas
# ─────────────────────────────────────────────────────────────────────────────

class K8sServicePort(BaseModel):
    name: Optional[str] = None
    port: int
    protocol: str
    target_port: str
    node_port: Optional[int] = None


class K8sEndpoint(BaseModel):
    ip: str
    port: Optional[int] = None
    node: Optional[str] = None


class K8sServiceDescribe(BaseModel):
    name: str
    namespace: str
    type: str = ""
    cluster_ip: Optional[str] = None
    external_ips: List[str] = []
    load_balancer_ip: Optional[str] = None
    selector: dict = {}
    labels: dict = {}
    ports: List[K8sServicePort] = []
    endpoints: List[K8sEndpoint] = []
    events: List[K8sEvent] = []
    age: str = ""


# ─────────────────────────────────────────────────────────────────────────────
# Ingress describe schemas
# ─────────────────────────────────────────────────────────────────────────────

class K8sIngressRule(BaseModel):
    host: Optional[str] = None
    paths: List[dict] = []


class K8sTLSEntry(BaseModel):
    hosts: List[str] = []
    secret_name: Optional[str] = None


class K8sIngressDescribe(BaseModel):
    name: str
    namespace: str
    ingress_class: Optional[str] = None
    rules: List[K8sIngressRule] = []
    tls: List[K8sTLSEntry] = []
    load_balancer_ips: List[str] = []
    labels: dict = {}
    annotations: dict = {}
    events: List[K8sEvent] = []
    age: str = ""


# ─────────────────────────────────────────────────────────────────────────────
# Deployment topology
# ─────────────────────────────────────────────────────────────────────────────

class K8sTopologyNode(BaseModel):
    id: str
    kind: str      # Deployment | Pod | Service | ConfigMap | Ingress
    name: str
    namespace: str
    status: str    # healthy | degraded | pending | unknown
    detail: str = ""  # e.g. "3/3 ready", "Running", "ClusterIP"


class K8sTopologyEdge(BaseModel):
    source: str
    target: str
    style: str = "solid"   # solid | dashed


class K8sDeploymentTopology(BaseModel):
    nodes: List[K8sTopologyNode]
    edges: List[K8sTopologyEdge]


# ─────────────────────────────────────────────────────────────────────────────
# Generic YAML edit / delete schemas
# ─────────────────────────────────────────────────────────────────────────────

class K8sResourceYaml(BaseModel):
    name: str
    namespace: Optional[str] = None
    resource_type: str
    yaml_content: str


class K8sYamlPatchRequest(BaseModel):
    yaml_content: str


class K8sDeleteResponse(BaseModel):
    name: str
    namespace: str
    deleted: bool
    message: str
