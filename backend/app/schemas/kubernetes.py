from pydantic import BaseModel
from typing import List, Optional
from datetime import datetime


class K8sCluster(BaseModel):
    name: str
    server: str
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
