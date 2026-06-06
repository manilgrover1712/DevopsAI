from pydantic import BaseModel
from typing import List, Optional
from datetime import datetime


class K8sCluster(BaseModel):
    name: str  # friendly display name
    context: str  # kubeconfig context (used for API calls)
    server: Optional[str] = None
    is_current: bool = False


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
