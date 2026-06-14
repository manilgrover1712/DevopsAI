export type Stat = { value: string; label: string };

export const heroStats: Stat[] = [
  { value: "99.9%", label: "Uptime SLA target" },
  { value: "<2s", label: "Median AI response" },
  { value: "50+", label: "Kubernetes actions" },
  { value: "24/7", label: "Endpoint monitoring" },
];

export type Integration = { name: string; note: string };

export const integrations: Integration[] = [
  { name: "Kubernetes", note: "Workloads & logs" },
  { name: "AWS", note: "Cost & IAM" },
  { name: "FastAPI", note: "Backend" },
  { name: "Ollama", note: "Local LLM" },
  { name: "PostgreSQL", note: "System of record" },
  { name: "Redis", note: "Task queue" },
];
