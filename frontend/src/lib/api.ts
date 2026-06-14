import axios from "axios";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

// ─── Shared types ────────────────────────────────────────────────────────────

export interface LogEntry {
  id: number;
  source: string;
  severity: string;
  raw_log: string;
  filename?: string | null;
  ai_analysis?: string | null;
  timestamp: string;
  created_at?: string | null;
}

export interface LogStatsResponse {
  total: number;
  analyzed: number;
  errors_and_criticals: number;
  this_week: number;
  by_severity: Record<string, number>;
  by_source: Record<string, number>;
}

export interface AwsSavedCredential {
  id: number;
  profile_name: string;
  aws_access_key_id: string;
  region: string;
  is_active: boolean;
  is_verified: boolean;
  source: string;
  created_at: string;
}

export interface AwsDetectedProfile {
  profile_name: string;
  region?: string | null;
  source?: string;
}

export interface AwsProfilesResponse {
  detected_profiles: AwsDetectedProfile[];
  saved_credentials: AwsSavedCredential[];
}

export interface ProposedActionFrame {
  action_token: string;
  plan_md: string;
  action_type?: string;
}

const api = axios.create({
  baseURL: `${API_URL}/api`,
  headers: { "Content-Type": "application/json" },
});

// JWT interceptor
api.interceptors.request.use((config) => {
  if (typeof window !== "undefined") {
    const token = localStorage.getItem("token");
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
  }
  return config;
});

// Redirect to login on 401
api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401 && typeof window !== "undefined") {
      localStorage.removeItem("token");
      window.location.href = "/login";
    }
    return Promise.reject(error);
  }
);

// Auth
export const authApi = {
  register: (data: { email: string; username: string; password: string; full_name?: string }) =>
    api.post("/auth/register", data),
  login: (data: { email: string; password: string }) =>
    api.post("/auth/login", data),
  me: () => api.get("/auth/me"),
  changePassword: (data: { current_password: string; new_password: string }) =>
    api.patch("/auth/password", data),
};

// Chat
export const chatApi = {
  send: (payload: { message: string; confirm_action?: boolean; action_token?: string }) =>
    api.post("/chat", payload),
  history: (limit = 50) => api.get(`/chat/history?limit=${limit}`),

  /** SSE streaming — POST /api/chat/stream, fires callbacks per frame. */
  stream: async (
    message: string,
    callbacks: {
      onToken?: (chunk: string) => void;
      onAction?: (frame: ProposedActionFrame) => void;
      onError?: (detail: string) => void;
      onDone?: () => void;
    }
  ) => {
    const token = typeof window !== "undefined" ? localStorage.getItem("token") : null;
    const resp = await fetch(`${API_URL}/api/chat/stream`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify({ message }),
    });

    if (!resp.ok) {
      const txt = await resp.text().catch(() => "");
      callbacks.onError?.(txt || `HTTP ${resp.status}`);
      return;
    }

    const reader = resp.body?.getReader();
    if (!reader) { callbacks.onError?.("No response body"); return; }

    const decoder = new TextDecoder();
    let buffer = "";

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop() ?? "";

      for (const line of lines) {
        if (!line.startsWith("data: ")) continue;
        const raw = line.slice(6).trim();
        if (!raw || raw === "[DONE]") continue;
        try {
          const frame = JSON.parse(raw);
          if (frame.type === "token") callbacks.onToken?.(frame.content ?? "");
          else if (frame.type === "action") callbacks.onAction?.(frame as ProposedActionFrame);
          else if (frame.type === "error") callbacks.onError?.(frame.detail ?? "Unknown error");
        } catch { /* ignore malformed frames */ }
      }
    }
    callbacks.onDone?.();
  },
};

// Logs
export const logsApi = {
  upload: (data: { raw_log: string; source?: string; severity?: string; filename?: string }) =>
    api.post("/logs/upload", data),
  uploadFile: (file: File) => {
    const formData = new FormData();
    formData.append("file", file);
    return api.post("/logs/upload-file", formData, {
      headers: { "Content-Type": "multipart/form-data" },
    });
  },
  analyze: (logId: number) => api.post("/logs/analyze", { log_id: logId }),
  list: (params?: { limit?: number; offset?: number; source?: string; severity?: string; has_analysis?: boolean }) => {
    const qs = new URLSearchParams();
    if (params?.limit != null) qs.append("limit", String(params.limit));
    if (params?.offset != null) qs.append("offset", String(params.offset));
    if (params?.source) qs.append("source", params.source);
    if (params?.severity) qs.append("severity", params.severity);
    if (params?.has_analysis != null) qs.append("has_analysis", String(params.has_analysis));
    const q = qs.toString();
    return api.get(`/logs${q ? `?${q}` : ""}`);
  },
  stats: () => api.get("/logs/stats"),
};

// Incidents
export const incidentsApi = {
  create: (data: { title: string; description?: string; severity?: string }) =>
    api.post("/incidents", data),
  list: (opts?: { status?: string; severity?: string; q?: string; limit?: number; offset?: number }) => {
    const params = new URLSearchParams();
    if (opts?.status) params.append("status", opts.status);
    if (opts?.severity) params.append("severity", opts.severity);
    if (opts?.q) params.append("q", opts.q);
    params.append("limit", String(opts?.limit ?? 50));
    if (opts?.offset != null) params.append("offset", String(opts.offset));
    return api.get(`/incidents?${params}`);
  },
  get: (id: number) => api.get(`/incidents/${id}`),
  update: (id: number, data: Record<string, unknown>) => api.patch(`/incidents/${id}`, data),
  remove: (id: number) => api.delete(`/incidents/${id}`),
  generateRca: (id: number) => api.post(`/incidents/${id}/rca`),
  listComments: (id: number) => api.get(`/incidents/${id}/comments`),
  addComment: (id: number, data: { content: string }) => api.post(`/incidents/${id}/comments`, data),
  getMetrics: () => api.get("/incidents/metrics"),
  assign: (id: number, data: { user_id: number | null }) => api.post(`/incidents/${id}/assign`, data),
};

// Dashboard
export const dashboardApi = {
  summary: () => api.get("/dashboard/summary"),
};

// Semantic search (ChromaDB-backed, per-user knowledge base)
export const searchApi = {
  search: (q: string, limit = 5) =>
    api.get<{ query: string; results: string[]; count: number }>(
      `/search?${new URLSearchParams({ q, limit: String(limit) })}`
    ),
};

// Health
export const healthApi = {
  get: () => api.get("/health"),
};

// Kubernetes
export const k8sApi = {
  getClusters: () => api.get("/k8s/clusters"),
  getNamespaces: (cluster?: string) => {
    const params = cluster ? `?cluster=${cluster}` : "";
    return api.get(`/k8s/namespaces${params}`);
  },
  getPods: (cluster?: string, namespace = "default") => {
    const params = new URLSearchParams();
    if (cluster) params.append("cluster", cluster);
    params.append("namespace", namespace);
    return api.get(`/k8s/pods?${params}`);
  },
  getPodLogs: (podName: string, cluster?: string, namespace = "default", container?: string) => {
    const params = new URLSearchParams();
    if (cluster) params.append("cluster", cluster);
    params.append("namespace", namespace);
    if (container) params.append("container", container);
    return api.get(`/k8s/pods/${podName}/logs?${params}`);
  },
  overview: (cluster?: string, namespace = "default") => {
    const params = new URLSearchParams();
    if (cluster) params.append("cluster", cluster);
    params.append("namespace", namespace);
    return api.get(`/k8s/overview?${params}`);
  },
  deployments: (cluster?: string, namespace = "default") => {
    const params = new URLSearchParams();
    if (cluster) params.append("cluster", cluster);
    params.append("namespace", namespace);
    return api.get(`/k8s/deployments?${params}`);
  },
  services: (cluster?: string, namespace = "default") => {
    const params = new URLSearchParams();
    if (cluster) params.append("cluster", cluster);
    params.append("namespace", namespace);
    return api.get(`/k8s/services?${params}`);
  },
  statefulsets: (cluster?: string, namespace = "default") => {
    const params = new URLSearchParams();
    if (cluster) params.append("cluster", cluster);
    params.append("namespace", namespace);
    return api.get(`/k8s/statefulsets?${params}`);
  },
  daemonsets: (cluster?: string, namespace = "default") => {
    const params = new URLSearchParams();
    if (cluster) params.append("cluster", cluster);
    params.append("namespace", namespace);
    return api.get(`/k8s/daemonsets?${params}`);
  },
  ingresses: (cluster?: string, namespace = "default") => {
    const params = new URLSearchParams();
    if (cluster) params.append("cluster", cluster);
    params.append("namespace", namespace);
    return api.get(`/k8s/ingresses?${params}`);
  },
  describePod: (podName: string, cluster?: string, namespace = "default") => {
    const params = new URLSearchParams();
    if (cluster) params.append("cluster", cluster);
    params.append("namespace", namespace);
    return api.get(`/k8s/pods/${podName}/describe?${params}`);
  },
  scan: (cluster?: string, namespace = "default") => {
    const params = new URLSearchParams();
    if (cluster) params.append("cluster", cluster);
    params.append("namespace", namespace);
    return api.post(`/k8s/scan?${params}`);
  },
  getNodes: (cluster?: string) => {
    const params = cluster ? `?cluster=${encodeURIComponent(cluster)}` : "";
    return api.get(`/k8s/nodes${params}`);
  },
  getClusterResources: (cluster?: string) => {
    const params = cluster ? `?cluster=${encodeURIComponent(cluster)}` : "";
    return api.get(`/k8s/cluster-resources${params}`);
  },
  describeNode: (nodeName: string, cluster?: string) => {
    const params = cluster ? `?cluster=${encodeURIComponent(cluster)}` : "";
    return api.get(`/k8s/nodes/${encodeURIComponent(nodeName)}/describe${params}`);
  },

  // ConfigMaps
  configMaps: (cluster?: string, namespace = "default") => {
    const params = new URLSearchParams({ namespace });
    if (cluster) params.append("cluster", cluster);
    return api.get(`/k8s/configmaps?${params}`);
  },
  describeConfigMap: (cmName: string, cluster?: string, namespace = "default") => {
    const params = new URLSearchParams({ namespace });
    if (cluster) params.append("cluster", cluster);
    return api.get(`/k8s/configmaps/${encodeURIComponent(cmName)}/describe?${params}`);
  },

  // Describe routes
  describeDeployment: (name: string, cluster?: string, namespace = "default") => {
    const params = new URLSearchParams({ namespace });
    if (cluster) params.append("cluster", cluster);
    return api.get(`/k8s/deployments/${encodeURIComponent(name)}/describe?${params}`);
  },
  deploymentTopology: (name: string, cluster?: string, namespace = "default") => {
    const params = new URLSearchParams({ namespace });
    if (cluster) params.append("cluster", cluster);
    return api.get(`/k8s/deployments/${encodeURIComponent(name)}/topology?${params}`);
  },
  clusterTopology: (cluster?: string, namespace = "default") => {
    const params = new URLSearchParams({ namespace });
    if (cluster) params.append("cluster", cluster);
    return api.get(`/k8s/topology?${params}`);
  },
  describeService: (name: string, cluster?: string, namespace = "default") => {
    const params = new URLSearchParams({ namespace });
    if (cluster) params.append("cluster", cluster);
    return api.get(`/k8s/services/${encodeURIComponent(name)}/describe?${params}`);
  },
  describeIngress: (name: string, cluster?: string, namespace = "default") => {
    const params = new URLSearchParams({ namespace });
    if (cluster) params.append("cluster", cluster);
    return api.get(`/k8s/ingresses/${encodeURIComponent(name)}/describe?${params}`);
  },

  // Generic YAML get / patch
  getResourceYaml: (resourceType: string, name: string, cluster?: string, namespace = "default") => {
    const params = new URLSearchParams({ namespace });
    if (cluster) params.append("cluster", cluster);
    return api.get(`/k8s/resources/${resourceType}/${encodeURIComponent(name)}/yaml?${params}`);
  },
  patchResourceYaml: (resourceType: string, name: string, yamlContent: string, cluster?: string, namespace = "default") => {
    const params = new URLSearchParams({ namespace });
    if (cluster) params.append("cluster", cluster);
    return api.put(`/k8s/resources/${resourceType}/${encodeURIComponent(name)}/yaml?${params}`, { yaml_content: yamlContent });
  },

  // Pod delete
  deletePod: (podName: string, cluster?: string, namespace = "default") => {
    const params = new URLSearchParams({ namespace });
    if (cluster) params.append("cluster", cluster);
    return api.delete(`/k8s/pods/${encodeURIComponent(podName)}?${params}`);
  },

  // WebSocket URL builder for pod exec (NOT an axios call)
  podExecWsUrl: (podName: string, namespace: string, cluster?: string, container?: string): string => {
    const token = typeof window !== "undefined" ? localStorage.getItem("token") ?? "" : "";
    const wsBase = (process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000")
      .replace(/^https/, "wss")
      .replace(/^http/, "ws");
    const params = new URLSearchParams({ namespace, token });
    if (cluster) params.append("cluster", cluster);
    if (container) params.append("container", container);
    return `${wsBase}/api/k8s/pods/${encodeURIComponent(podName)}/exec?${params}`;
  },
};

// AWS
export const awsApi = {
  getProfiles: () => api.get("/aws/profiles"),
  saveCredentials: (data: {
    profile_name: string;
    aws_access_key_id: string;
    aws_secret_access_key: string;
    aws_session_token?: string;
    region?: string;
  }) => api.post("/aws/credentials", data),
  testConnection: (data: {
    aws_access_key_id: string;
    aws_secret_access_key: string;
    aws_session_token?: string;
    region?: string;
    profile_name?: string;
  }) => api.post("/aws/test-connection", data),
  testProfile: (profileName: string) => api.post(`/aws/test-profile/${profileName}`),
  verifyCredential: (id: number) => api.patch(`/aws/credentials/${id}/verify`),
  deleteCredential: (id: number) => api.delete(`/aws/credentials/${id}`),
};

// Cost (AWS Cost Explorer + reports)
export const costApi = {
  summary: () => api.get("/aws/cost/summary"),
  reports: (params?: { limit?: number; profile_name?: string }) => {
    const qs = new URLSearchParams();
    if (params?.limit != null) qs.append("limit", String(params.limit));
    if (params?.profile_name) qs.append("profile_name", params.profile_name);
    const q = qs.toString();
    return api.get(`/aws/cost/reports${q ? `?${q}` : ""}`);
  },
  explorer: (data: {
    profile_name?: string;
    credential_id?: number;
    region?: string;
    days?: number;
  }) => api.post("/aws/cost/explorer", data),
  scan: (data: {
    profile_name?: string;
    credential_id?: number;
    region?: string;
    async_scan?: boolean;
  }) => api.post("/aws/cost/scan", data),
  resetReports: () => api.delete("/aws/cost/reports"),
};

// IAM Analyzer
export interface UnusedServiceAccess {
  service: string;
  permission_scope: string;
  last_accessed_days_ago: number | null;
  policy_name: string;
}

export interface IamRoleFinding {
  role_name: string;
  role_arn: string;
  role_last_used_days_ago: number | null;
  severity: string;
  unused_services: UnusedServiceAccess[];
}

export interface IamAnalyzeResponse {
  findings: IamRoleFinding[];
  total_roles_analyzed: number;
  scan_duration_seconds: number;
  error: string | null;
}

export const iamApi = {
  analyze: (data: {
    profile_name?: string;
    credential_id?: number;
    region?: string;
    unused_days?: number;
    max_roles?: number;
  }) => api.post<IamAnalyzeResponse>("/aws/iam/analyze", data),
};

// Users (admin)
export const usersApi = {
  list: () => api.get("/users"),
  create: (data: {
    email: string;
    username: string;
    password: string;
    full_name?: string;
    role?: string;
    permissions?: string[];
  }) => api.post("/users", data),
  update: (id: number, data: { role?: string; permissions?: string[]; password?: string }) =>
    api.patch(`/users/${id}`, data),
  remove: (id: number) => api.delete(`/users/${id}`),
};

// Endpoint / SSL health monitors
export interface EndpointMonitor {
  id: number;
  user_id: number;
  name: string;
  url: string;
  check_interval_seconds: number;
  enabled: boolean;
  last_checked_at: string | null;
  last_status: "up" | "down" | "degraded" | "unknown";
  last_response_time_ms: number | null;
  last_cert_expiry_days: number | null;
  last_error: string | null;
  open_incident_id: number | null;
  project_id: number | null;
  created_at: string;
}

export interface CheckResult {
  id: number;
  monitor_id: number;
  checked_at: string;
  is_up: boolean;
  status_code: number | null;
  response_time_ms: number | null;
  cert_expiry_days: number | null;
  error: string | null;
}

export interface MonitorProject {
  id: number;
  user_id: number;
  name: string;
  description: string | null;
  created_at: string;
  monitors: EndpointMonitor[];
}

export const monitorsApi = {
  list: () => api.get<EndpointMonitor[]>("/monitors"),
  create: (data: { name: string; url: string; check_interval_seconds?: number; enabled?: boolean; project_id?: number | null }) =>
    api.post<EndpointMonitor>("/monitors", data),
  update: (id: number, data: Partial<{ name: string; url: string; check_interval_seconds: number; enabled: boolean; project_id: number | null }>) =>
    api.patch<EndpointMonitor>(`/monitors/${id}`, data),
  remove: (id: number) => api.delete(`/monitors/${id}`),
  check: (id: number) => api.post<CheckResult>(`/monitors/${id}/check`),
  history: (id: number, limit = 50) => api.get<CheckResult[]>(`/monitors/${id}/history?limit=${limit}`),
};

export const projectsApi = {
  list: () => api.get<MonitorProject[]>("/monitor-projects"),
  create: (data: { name: string; description?: string }) =>
    api.post<MonitorProject>("/monitor-projects", data),
  update: (id: number, data: { name?: string; description?: string }) =>
    api.patch<MonitorProject>(`/monitor-projects/${id}`, data),
  remove: (id: number) => api.delete(`/monitor-projects/${id}`),
};

// Per-user AI model configuration
export const aiConfigApi = {
  get: () => api.get("/ai-config"),
  save: (data: { provider: string; model_name: string; base_url?: string; api_key?: string }) =>
    api.put("/ai-config", data),
  remove: () => api.delete("/ai-config"),
  test: () => api.post("/ai-config/test"),
};

export default api;
