import axios from "axios";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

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
};

// Chat
export const chatApi = {
  send: (payload: { message: string; confirm_action?: boolean; action_token?: string }) =>
    api.post("/chat", payload),
  history: (limit = 50) => api.get(`/chat/history?limit=${limit}`),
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
};

// Dashboard
export const dashboardApi = {
  summary: () => api.get("/dashboard/summary"),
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
  scan: (cluster?: string, namespace = "default") => {
    const params = new URLSearchParams();
    if (cluster) params.append("cluster", cluster);
    params.append("namespace", namespace);
    return api.post(`/k8s/scan?${params}`);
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

// Per-user AI model configuration
export const aiConfigApi = {
  get: () => api.get("/ai-config"),
  save: (data: { provider: string; model_name: string; base_url?: string; api_key?: string }) =>
    api.put("/ai-config", data),
  remove: () => api.delete("/ai-config"),
  test: () => api.post("/ai-config/test"),
};

export default api;
