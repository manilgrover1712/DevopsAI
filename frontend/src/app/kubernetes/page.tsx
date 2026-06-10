"use client";

import { useEffect, useState, useRef } from "react";
import dynamic from "next/dynamic";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { k8sApi, incidentsApi } from "@/lib/api";
import { useRequireFeature } from "@/hooks/useRequireFeature";
import { PageLayout } from "@/components/PageLayout";
import { TableRowsSkeleton } from "@/components/LoadingSkeleton";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import {
  Box, Server, AlertTriangle, CheckCircle, RefreshCw,
  Loader2, Scan, X, Layers, Network, Route, Search,
  Copy, Download, AlertCircle, Activity, Plus, Cpu, MemoryStick,
  Terminal, Trash2, FileCode, FileText, ChevronRight, Globe, Lock,
} from "lucide-react";
import toast from "react-hot-toast";
import { cn } from "@/lib/utils";
import yaml from "js-yaml";

// Shell panel: SSR-isolated (xterm accesses window/document)
const PodShellPanel = dynamic(() => import("./PodShellPanel"), { ssr: false });

// ─── Types ────────────────────────────────────────────────────────────────────
type TabId = "pods" | "deployments" | "services" | "statefulsets" | "daemonsets" | "ingresses" | "nodes" | "configmaps";
type DetailTab = "info" | "events" | "logs";

interface K8sNode {
  name: string;
  status: "Ready" | "NotReady";
  roles: string[];
  cpu_capacity: string;
  memory_capacity: string;
  cpu_allocatable: string;
  memory_allocatable: string;
  pods_allocatable: number;
  k8s_version: string;
  os_image: string;
  age: string;
  internal_ip?: string;
}

interface ClusterResources {
  nodes_total: number;
  nodes_ready: number;
  cpu_allocatable_m: number;
  cpu_requested_m: number;
  cpu_used_m: number | null;
  memory_allocatable_bytes: number;
  memory_requested_bytes: number;
  memory_used_bytes: number | null;
  pods_allocatable: number;
  pods_running: number;
  cpu_request_pct: number;
  memory_request_pct: number;
  cpu_allocatable_display: string;
  memory_allocatable_display: string;
  cpu_requested_display: string;
  memory_requested_display: string;
  cpu_used_display: string | null;
  memory_used_display: string | null;
}

interface Pod {
  name: string;
  namespace: string;
  status: string;
  phase: string;
  ready: string;
  restarts: number;
  node?: string;
  ip?: string;
  age: string;
  is_healthy: boolean;
  containers?: ContainerStatus[];
}

interface ContainerStatus {
  name: string;
  ready: boolean;
  restart_count: number;
  state: string;
  reason?: string;
  message?: string;
}

interface PodDescribe {
  name: string;
  namespace: string;
  node?: string;
  conditions: PodCondition[];
  containers: ContainerResources[];
  events: K8sEvent[];
}

interface PodCondition {
  type: string;
  status: string;
  reason?: string;
  message?: string;
  last_transition?: string;
}

interface ContainerResources {
  name: string;
  image?: string;
  requests: Record<string, string>;
  limits: Record<string, string>;
}

interface K8sEvent {
  type: string;
  reason?: string;
  message?: string;
  count: number;
  last_time?: string;
}

interface NodeTaint {
  key: string;
  value?: string;
  effect: string;  // "NoSchedule" | "PreferNoSchedule" | "NoExecute"
}

interface NodeCondition {
  type: string;
  status: string;
  reason?: string;
  message?: string;
  last_transition?: string;
}

interface NodePod {
  name: string;
  namespace: string;
  status: string;
  ready: string;
  restarts: number;
  cpu_requested?: string;
  memory_requested?: string;
  age: string;
}

interface NodeDescribe {
  name: string;
  status: string;
  roles: string[];
  internal_ip?: string;
  external_ip?: string;
  cpu_capacity: string;
  memory_capacity: string;
  pods_capacity: number;
  cpu_allocatable: string;
  memory_allocatable: string;
  pods_allocatable: number;
  cpu_requested_m: number;
  memory_requested_bytes: number;
  cpu_requested_display: string;
  memory_requested_display: string;
  cpu_request_pct: number;
  memory_request_pct: number;
  cpu_used_m?: number | null;
  memory_used_bytes?: number | null;
  cpu_used_display?: string | null;
  memory_used_display?: string | null;
  k8s_version: string;
  os_image: string;
  kernel_version?: string;
  container_runtime?: string;
  architecture?: string;
  age: string;
  conditions: NodeCondition[];
  events: K8sEvent[];
  pods: NodePod[];
  pods_running: number;
  pods_total: number;
  instance_type?: string;
  node_group?: string;
  taints: NodeTaint[];
  cpu_allocatable_display: string;
  memory_allocatable_display: string;
}

interface Overview {
  cluster: string;
  cluster_display_name: string;
  namespace: string;
  pods_total: number;
  pods_healthy: number;
  pods_unhealthy: number;
  deployments: number;
  services: number;
  statefulsets: number;
  daemonsets: number;
  ingresses: number;
  error?: string | null;
  error_type?: string | null;  // "auth" | "network" | "unknown"
}

interface K8sClusterInfo {
  name: string;
  context: string;
  server?: string;
  is_current: boolean;
  provider: string;  // "eks" | "aks" | "gke" | "generic"
}

// ─── New interfaces for CRUD features ─────────────────────────────────────────

interface ConfigMap { name: string; namespace: string; data_keys: string[]; age: string; }
interface ConfigMapDescribe {
  name: string; namespace: string;
  labels: Record<string, string>; annotations: Record<string, string>;
  data: Record<string, string>; events: K8sEvent[]; age: string;
}
interface DeploymentDescribe {
  name: string; namespace: string;
  replicas: number; ready_replicas: number; available_replicas: number; updated_replicas: number;
  strategy: string; max_surge?: string; max_unavailable?: string;
  selector: Record<string, string>; labels: Record<string, string>;
  conditions: PodCondition[]; events: K8sEvent[]; pods: NodePod[]; age: string;
}
interface ServicePort { name?: string; port: number; protocol: string; target_port: string; node_port?: number; }
interface Endpoint { ip: string; port?: number; node?: string; }
interface ServiceDescribe {
  name: string; namespace: string; type: string;
  cluster_ip?: string; external_ips: string[]; load_balancer_ip?: string;
  selector: Record<string, string>; labels: Record<string, string>;
  ports: ServicePort[]; endpoints: Endpoint[]; events: K8sEvent[]; age: string;
}
interface IngressRule {
  host?: string;
  paths: Array<{ path: string; path_type: string; backend_service: string; backend_port: number }>;
}
interface TLSEntry { hosts: string[]; secret_name?: string; }
interface IngressDescribe {
  name: string; namespace: string; ingress_class?: string;
  rules: IngressRule[]; tls: TLSEntry[]; load_balancer_ips: string[];
  labels: Record<string, string>; annotations: Record<string, string>;
  events: K8sEvent[]; age: string;
}
interface Deployment { name: string; namespace: string; ready: string; replicas: number; available: number; age: string; status: string; }
interface Service { name: string; namespace: string; type: string; cluster_ip?: string; ports: string; age: string; }
interface Ingress { name: string; namespace: string; hosts: string; age: string; status: string; }

// ─── Constants ────────────────────────────────────────────────────────────────
const TABS: { id: TabId; label: string; icon: typeof Box }[] = [
  { id: "pods", label: "Pods", icon: Box },
  { id: "deployments", label: "Deployments", icon: Layers },
  { id: "services", label: "Services", icon: Network },
  { id: "statefulsets", label: "StatefulSets", icon: Server },
  { id: "daemonsets", label: "DaemonSets", icon: Server },
  { id: "ingresses", label: "Ingress", icon: Route },
  { id: "configmaps", label: "ConfigMaps", icon: FileText },
  { id: "nodes", label: "Nodes", icon: Cpu },
];

const DETAIL_TABS: { id: DetailTab; label: string }[] = [
  { id: "info", label: "Info" },
  { id: "events", label: "Events" },
  { id: "logs", label: "Logs" },
];

// ─── Helpers ──────────────────────────────────────────────────────────────────
function getStatusStyle(status: string) {
  if (["Running", "Succeeded", "Available", "Ready", "Active"].some((s) => status.includes(s)))
    return "badge-green";
  if (["CrashLoopBackOff", "OOMKilled", "Error", "Failed", "NotReady"].some((s) => status.includes(s)))
    return "badge-red";
  if (["Pending", "Progressing"].some((s) => status.includes(s))) return "badge-yellow";
  if (["ImagePullBackOff", "ErrImagePull"].some((s) => status.includes(s))) return "badge-orange";
  return "badge-gray";
}

function timeAgo(iso: string) {
  try {
    const diff = Date.now() - new Date(iso).getTime();
    const m = Math.floor(diff / 60000);
    if (m < 1) return "just now";
    if (m < 60) return `${m}m ago`;
    const h = Math.floor(m / 60);
    if (h < 24) return `${h}h ago`;
    return `${Math.floor(h / 24)}d ago`;
  } catch {
    return iso;
  }
}

// ─── Pod Detail Panel ─────────────────────────────────────────────────────────
function PodDetailPanel({
  pod,
  cluster,
  namespace,
  onClose,
  onRaiseIncident,
  onShell,
  onEdit,
  onDelete,
}: {
  pod: Pod;
  cluster: string;
  namespace: string;
  onClose: () => void;
  onRaiseIncident: (pod: Pod) => void;
  onShell?: () => void;
  onEdit?: () => void;
  onDelete?: () => void;
}) {
  const [activeTab, setActiveTab] = useState<DetailTab>("info");
  const [logSearch, setLogSearch] = useState("");
  const logRef = useRef<HTMLPreElement>(null);

  const { data: describeData, isLoading: loadingDescribe } = useQuery({
    queryKey: ["k8sDescribe", pod.name, cluster, namespace],
    queryFn: () => k8sApi.describePod(pod.name, cluster, namespace).then((r) => r.data as PodDescribe),
    enabled: activeTab === "events" || activeTab === "info",
    staleTime: 30000,
  });

  const { data: logData, isLoading: loadingLogs } = useQuery({
    queryKey: ["k8sLogs", pod.name, cluster, namespace],
    queryFn: () => k8sApi.getPodLogs(pod.name, cluster, namespace).then((r) => r.data),
    enabled: activeTab === "logs",
    staleTime: 15000,
  });

  const rawLogs: string = (logData as { logs?: string })?.logs ?? "";
  const filteredLogs = logSearch
    ? rawLogs
        .split("\n")
        .filter((l) => l.toLowerCase().includes(logSearch.toLowerCase()))
        .join("\n")
    : rawLogs;

  const copyLogs = () => {
    if (rawLogs) { navigator.clipboard.writeText(rawLogs); toast.success("Logs copied"); }
  };

  const downloadLogs = () => {
    if (rawLogs) {
      const blob = new Blob([rawLogs], { type: "text/plain" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url; a.download = `${pod.name}.log`; a.click();
      URL.revokeObjectURL(url);
    }
  };

  return (
    <div className="flex flex-col bg-dark-900/60 border border-dark-700/40 rounded-2xl overflow-hidden h-full">
      {/* Panel header */}
      <div className="flex items-start justify-between p-4 border-b border-dark-700/40 flex-shrink-0 gap-2">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 mb-1.5">
            <div className={cn("w-2 h-2 rounded-full flex-shrink-0", pod.is_healthy ? "bg-success" : "bg-danger animate-pulse")} />
            <span className="text-sm font-mono text-dark-100 truncate">{pod.name}</span>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <span className={`badge ${getStatusStyle(pod.status)}`}>{pod.status}</span>
            <span className="text-[11px] text-dark-500">
              restarts:{" "}
              <span className={pod.restarts > 5 ? "text-danger font-semibold" : "text-dark-300"}>
                {pod.restarts}
              </span>
            </span>
            <span className="text-[11px] text-dark-500">{pod.age}</span>
          </div>
        </div>
        <div className="flex items-center gap-1 flex-shrink-0 flex-wrap justify-end">
          {onShell && (
            <button onClick={onShell} className="btn-secondary text-xs !py-1 !px-2 flex items-center gap-1" title="Open shell">
              <Terminal className="w-3 h-3" /> Shell
            </button>
          )}
          {onEdit && (
            <button onClick={onEdit} className="btn-secondary text-xs !py-1 !px-2 flex items-center gap-1" title="View/edit YAML">
              <FileCode className="w-3 h-3" /> YAML
            </button>
          )}
          {onDelete && (
            <button onClick={onDelete} className="text-xs !py-1 !px-2 flex items-center gap-1 rounded-lg border border-danger/40 text-danger hover:bg-danger/10 transition-colors" title="Delete pod">
              <Trash2 className="w-3 h-3" /> Delete
            </button>
          )}
          <button
            onClick={() => onRaiseIncident(pod)}
            className="btn-secondary text-xs !py-1 !px-2 flex items-center gap-1"
          >
            <Plus className="w-3 h-3" /> Incident
          </button>
          <button onClick={onClose} className="text-dark-400 hover:text-dark-100 p-1 rounded-lg hover:bg-dark-800">
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Sub-tabs */}
      <div className="flex border-b border-dark-700/40 flex-shrink-0">
        {DETAIL_TABS.map((t) => (
          <button
            key={t.id}
            onClick={() => setActiveTab(t.id)}
            className={cn(
              "flex-1 py-2.5 text-xs font-medium transition-all border-b-2",
              activeTab === t.id
                ? "text-primary-400 border-primary-500 bg-primary-600/5"
                : "text-dark-400 hover:text-dark-200 border-transparent"
            )}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Tab content */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4">

        {/* ── INFO TAB ── */}
        {activeTab === "info" && (
          <>
            <section>
              <h3 className="text-[10px] uppercase tracking-wider text-dark-500 font-semibold mb-2">Pod</h3>
              <dl className="space-y-1.5">
                {([
                  ["Namespace", namespace],
                  ["Node", pod.node || "—"],
                  ["IP", pod.ip || "—"],
                  ["Phase", pod.phase],
                  ["Ready", pod.ready],
                  ["Age", pod.age],
                ] as [string, string][]).map(([k, v]) => (
                  <div key={k} className="flex gap-2 text-xs">
                    <dt className="text-dark-500 w-20 flex-shrink-0">{k}</dt>
                    <dd className="text-dark-200 font-mono truncate">{v}</dd>
                  </div>
                ))}
              </dl>
            </section>

            {pod.containers && pod.containers.length > 0 && (
              <section>
                <h3 className="text-[10px] uppercase tracking-wider text-dark-500 font-semibold mb-2">Containers</h3>
                <div className="space-y-2">
                  {pod.containers.map((c) => (
                    <div key={c.name} className="rounded-lg bg-dark-800/50 border border-dark-700/30 p-2.5">
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <span className="text-xs font-mono text-dark-100 truncate">{c.name}</span>
                        <span className={`badge text-[10px] ${c.ready ? "badge-green" : "badge-red"}`}>
                          {c.ready ? "ready" : "not ready"}
                        </span>
                      </div>
                      <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] text-dark-400">
                        <span>
                          state:{" "}
                          <span className={c.state === "running" ? "text-success" : "text-warning"}>{c.state}</span>
                        </span>
                        <span>
                          restarts:{" "}
                          <span className={c.restart_count > 5 ? "text-danger font-medium" : "text-dark-300"}>
                            {c.restart_count}
                          </span>
                        </span>
                        {c.reason && <span className="text-danger">{c.reason}</span>}
                      </div>
                      {c.message && (
                        <p className="text-[10px] text-danger/80 mt-1 line-clamp-2">{c.message}</p>
                      )}
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* Resources from describe */}
            {loadingDescribe ? (
              <div className="flex items-center gap-2 text-dark-500 text-xs py-2">
                <Loader2 className="w-3.5 h-3.5 animate-spin" /> Loading resource info...
              </div>
            ) : describeData?.containers && describeData.containers.length > 0 && (
              <section>
                <h3 className="text-[10px] uppercase tracking-wider text-dark-500 font-semibold mb-2">Resources</h3>
                <div className="space-y-2">
                  {describeData.containers.map((c) => (
                    <div key={c.name} className="rounded-lg bg-dark-800/50 border border-dark-700/30 p-2.5">
                      <p className="text-xs font-mono text-dark-300 mb-1">{c.name}</p>
                      {c.image && (
                        <p className="text-[10px] text-dark-500 font-mono truncate mb-2">{c.image}</p>
                      )}
                      <div className="grid grid-cols-2 gap-2 text-[11px]">
                        <div>
                          <p className="text-dark-500 text-[10px] mb-0.5">CPU</p>
                          <p className="text-dark-300">
                            <span className="text-dark-500">req</span> {c.requests.cpu || "—"}{" "}
                            <span className="text-dark-600">/</span>{" "}
                            <span className="text-dark-500">lim</span> {c.limits.cpu || "—"}
                          </p>
                        </div>
                        <div>
                          <p className="text-dark-500 text-[10px] mb-0.5">Memory</p>
                          <p className="text-dark-300">
                            <span className="text-dark-500">req</span> {c.requests.memory || "—"}{" "}
                            <span className="text-dark-600">/</span>{" "}
                            <span className="text-dark-500">lim</span> {c.limits.memory || "—"}
                          </p>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* Conditions */}
            {describeData?.conditions && describeData.conditions.length > 0 && (
              <section>
                <h3 className="text-[10px] uppercase tracking-wider text-dark-500 font-semibold mb-2">Conditions</h3>
                <div className="space-y-1.5">
                  {describeData.conditions.map((cond) => (
                    <div
                      key={cond.type}
                      className={cn(
                        "rounded-lg p-2.5 border text-xs",
                        cond.status === "True"
                          ? "bg-success/5 border-success/20"
                          : "bg-danger/5 border-danger/20"
                      )}
                    >
                      <div className="flex items-center gap-1.5">
                        {cond.status === "True" ? (
                          <CheckCircle className="w-3.5 h-3.5 text-success flex-shrink-0" />
                        ) : (
                          <AlertCircle className="w-3.5 h-3.5 text-danger flex-shrink-0" />
                        )}
                        <span className="font-medium text-dark-200">{cond.type}</span>
                        {cond.reason && (
                          <span className="ml-auto text-dark-500 text-[10px]">{cond.reason}</span>
                        )}
                      </div>
                      {cond.message && cond.status !== "True" && (
                        <p className="text-[10px] text-danger/80 mt-1 ml-5 leading-relaxed">{cond.message}</p>
                      )}
                    </div>
                  ))}
                </div>
              </section>
            )}
          </>
        )}

        {/* ── EVENTS TAB ── */}
        {activeTab === "events" && (
          <section>
            <h3 className="text-[10px] uppercase tracking-wider text-dark-500 font-semibold mb-3">Pod Events</h3>
            {loadingDescribe ? (
              <div className="flex items-center gap-2 text-dark-500 text-xs py-8 justify-center">
                <Loader2 className="w-4 h-4 animate-spin" /> Loading events...
              </div>
            ) : !describeData?.events?.length ? (
              <div className="text-center py-10 text-dark-500 text-xs">
                <Activity className="w-8 h-8 mx-auto mb-2 opacity-30" />
                No events recorded for this pod
              </div>
            ) : (
              <div className="space-y-2">
                {describeData.events.map((e, i) => (
                  <div
                    key={i}
                    className={cn(
                      "rounded-lg border p-2.5 text-xs",
                      e.type === "Warning"
                        ? "bg-danger/5 border-danger/20"
                        : "bg-dark-800/40 border-dark-700/30"
                    )}
                  >
                    <div className="flex items-center gap-2 mb-1">
                      <span className={cn(
                        "font-semibold text-[10px] uppercase tracking-wider",
                        e.type === "Warning" ? "text-danger" : "text-dark-500"
                      )}>
                        {e.type}
                      </span>
                      {e.reason && <span className="font-mono text-dark-200">{e.reason}</span>}
                      <span className="ml-auto text-dark-500 flex-shrink-0 font-mono">×{e.count}</span>
                    </div>
                    {e.message && (
                      <p className="text-dark-400 leading-relaxed">{e.message}</p>
                    )}
                    {e.last_time && (
                      <p className="text-[10px] text-dark-600 mt-1">{timeAgo(e.last_time)}</p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {/* ── LOGS TAB ── */}
        {activeTab === "logs" && (
          <section className="space-y-2">
            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-dark-500" />
                <input
                  className="input !pl-8 !py-1.5 text-xs"
                  placeholder="Search logs..."
                  value={logSearch}
                  onChange={(e) => setLogSearch(e.target.value)}
                />
              </div>
              <button
                onClick={copyLogs}
                disabled={!rawLogs}
                title="Copy logs"
                className="btn-secondary !py-1.5 !px-2.5"
              >
                <Copy className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={downloadLogs}
                disabled={!rawLogs}
                title="Download logs"
                className="btn-secondary !py-1.5 !px-2.5"
              >
                <Download className="w-3.5 h-3.5" />
              </button>
            </div>
            {logSearch && filteredLogs && (
              <p className="text-[10px] text-dark-500">
                {filteredLogs.split("\n").filter(Boolean).length} matching lines
              </p>
            )}
            {loadingLogs ? (
              <div className="flex items-center gap-2 text-dark-500 text-xs py-8 justify-center">
                <Loader2 className="w-4 h-4 animate-spin" /> Fetching logs...
              </div>
            ) : (
              <pre
                ref={logRef}
                className="bg-dark-950/80 border border-dark-700/30 rounded-xl p-3 text-[11px] text-dark-300 font-mono whitespace-pre-wrap leading-relaxed max-h-[420px] overflow-y-auto"
              >
                {filteredLogs || "No logs available."}
              </pre>
            )}
          </section>
        )}
      </div>
    </div>
  );
}

// ─── Node Detail Panel ────────────────────────────────────────────────────────
type NodeDetailTab = "overview" | "pods" | "conditions" | "events";

function NodeDetailPanel({
  node,
  cluster,
  onClose,
}: {
  node: K8sNode;
  cluster: string | undefined;
  onClose: () => void;
}) {
  const [activeTab, setActiveTab] = useState<NodeDetailTab>("overview");
  const [podSearch, setPodSearch] = useState("");

  const { data: nd, isLoading } = useQuery({
    queryKey: ["k8sNodeDescribe", node.name, cluster],
    queryFn: () => k8sApi.describeNode(node.name, cluster).then((r) => r.data as NodeDescribe),
    staleTime: 30000,
  });

  const warningEventCount = (nd?.events ?? []).filter((e) => e.type === "Warning").length;
  const problemConditionCount = (nd?.conditions ?? []).filter((c) => c.status !== "True").length;

  const filteredPods = (nd?.pods ?? []).filter((p) =>
    !podSearch || p.name.toLowerCase().includes(podSearch.toLowerCase()) ||
    p.namespace.toLowerCase().includes(podSearch.toLowerCase())
  );

  // Condition health chips for overview
  const CONDITION_TYPES = ["Ready", "MemoryPressure", "DiskPressure", "PIDPressure", "NetworkUnavailable"] as const;

  const nodeTabs: { id: NodeDetailTab; label: string; badge?: number; badgeColor?: string }[] = [
    { id: "overview", label: "Overview" },
    { id: "pods", label: "Pods", badge: nd?.pods_total, badgeColor: "bg-dark-700/60 text-dark-400" },
    {
      id: "conditions",
      label: "Conditions",
      badge: problemConditionCount || undefined,
      badgeColor: "bg-warning/20 text-warning",
    },
    {
      id: "events",
      label: "Events",
      badge: warningEventCount || undefined,
      badgeColor: "bg-danger/20 text-danger",
    },
  ];

  return (
    <div className="flex flex-col bg-dark-900/60 border border-dark-700/40 rounded-2xl overflow-hidden h-full">
      {/* Header */}
      <div className="flex items-start justify-between p-4 border-b border-dark-700/40 flex-shrink-0 gap-2">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 mb-1.5">
            <div className={cn(
              "w-2 h-2 rounded-full flex-shrink-0",
              node.status === "Ready" ? "bg-success" : "bg-danger animate-pulse"
            )} />
            <span className="text-sm font-mono text-dark-100 truncate">{node.name}</span>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <span className={`badge ${node.status === "Ready" ? "badge-green" : "badge-red"}`}>{node.status}</span>
            {node.roles.map((r) => (
              <span key={r} className={cn("badge text-[10px]", r === "control-plane" ? "badge-blue" : "badge-gray")}>
                {r}
              </span>
            ))}
            <span className="text-[11px] text-dark-500">{node.age}</span>
          </div>
        </div>
        <button onClick={onClose} className="text-dark-400 hover:text-dark-100 p-1 rounded-lg hover:bg-dark-800 flex-shrink-0">
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Sub-tabs */}
      <div className="flex border-b border-dark-700/40 flex-shrink-0">
        {nodeTabs.map((t) => (
          <button
            key={t.id}
            onClick={() => setActiveTab(t.id)}
            className={cn(
              "flex-1 py-2.5 text-xs font-medium transition-all border-b-2 flex items-center justify-center gap-1.5",
              activeTab === t.id
                ? "text-primary-400 border-primary-500 bg-primary-600/5"
                : "text-dark-400 hover:text-dark-200 border-transparent"
            )}
          >
            {t.label}
            {t.badge != null && t.badge > 0 && (
              <span className={cn("text-[10px] font-bold rounded-full px-1.5 py-0.5 min-w-[18px] text-center leading-none", t.badgeColor)}>
                {t.badge}
              </span>
            )}
          </button>
        ))}
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {isLoading && (
          <div className="flex items-center gap-2 text-dark-500 text-xs py-8 justify-center">
            <Loader2 className="w-4 h-4 animate-spin" /> Loading node details...
          </div>
        )}

        {/* ── OVERVIEW TAB ── */}
        {!isLoading && activeTab === "overview" && nd && (
          <>
            {/* Condition health chips */}
            <section>
              <h3 className="text-[10px] uppercase tracking-wider text-dark-500 font-semibold mb-2">Health</h3>
              <div className="flex flex-wrap gap-1.5">
                {CONDITION_TYPES.map((ct) => {
                  const cond = nd.conditions.find((c) => c.type === ct);
                  const isReady = ct === "Ready";
                  // For Ready: True=good. For *Pressure/NetworkUnavailable: True=bad
                  const isGood = isReady ? cond?.status === "True" : cond?.status !== "True";
                  return (
                    <span
                      key={ct}
                      title={cond?.message || undefined}
                      className={cn(
                        "badge text-[10px]",
                        !cond ? "badge-gray opacity-50" :
                        isGood ? "badge-green" : "badge-red"
                      )}
                    >
                      {ct}
                    </span>
                  );
                })}
              </div>
            </section>

            {/* Resource allocation bars */}
            <section className="rounded-xl bg-dark-800/40 border border-dark-700/30 p-3 space-y-3">
              <h3 className="text-[10px] uppercase tracking-wider text-dark-500 font-semibold">Resources</h3>
              <AllocationBar
                label="CPU"
                icon={Cpu}
                pct={nd.cpu_request_pct}
                requested={nd.cpu_requested_display}
                allocatable={nd.cpu_allocatable_display || nd.cpu_allocatable}
                used={nd.cpu_used_display}
              />
              <AllocationBar
                label="Memory"
                icon={MemoryStick}
                pct={nd.memory_request_pct}
                requested={nd.memory_requested_display}
                allocatable={nd.memory_allocatable_display || nd.memory_allocatable}
                used={nd.memory_used_display}
              />
              <div className="flex gap-3 text-[11px] text-dark-500 pt-1 flex-wrap">
                <span>capacity cpu <span className="text-dark-300 font-mono">{nd.cpu_capacity}</span></span>
                <span>· mem <span className="text-dark-300 font-mono">{nd.memory_capacity}</span></span>
                <span>· pods <span className="text-dark-300 font-mono">{nd.pods_running}/{nd.pods_capacity}</span></span>
              </div>
            </section>

            {/* Node metadata */}
            <section>
              <h3 className="text-[10px] uppercase tracking-wider text-dark-500 font-semibold mb-2">Info</h3>
              <dl className="space-y-1.5">
                {([
                  nd.instance_type ? ["Instance", nd.instance_type] : null,
                  nd.node_group    ? ["Node Group", nd.node_group]  : null,
                  ["Version", nd.k8s_version],
                  ["OS", nd.os_image],
                  nd.kernel_version ? ["Kernel", nd.kernel_version] : null,
                  nd.container_runtime ? ["Runtime", nd.container_runtime] : null,
                  nd.architecture ? ["Arch", nd.architecture] : null,
                  nd.internal_ip ? ["Internal IP", nd.internal_ip] : null,
                  nd.external_ip ? ["External IP", nd.external_ip] : null,
                  ["Age", nd.age],
                ] as ([string, string] | null)[]).filter((x): x is [string, string] => x !== null).map(([k, v]) => (
                  <div key={k} className="flex gap-2 text-xs">
                    <dt className="text-dark-500 w-24 flex-shrink-0">{k}</dt>
                    <dd className="text-dark-200 font-mono truncate">{v}</dd>
                  </div>
                ))}
              </dl>
            </section>

            {/* Taints — only shown when node has taints */}
            {nd.taints.length > 0 && (
              <section>
                <h3 className="text-[10px] uppercase tracking-wider text-dark-500 font-semibold mb-2">Taints</h3>
                <div className="flex flex-wrap gap-1.5">
                  {nd.taints.map((t, i) => (
                    <span
                      key={i}
                      className={cn(
                        "badge text-[10px] font-mono",
                        t.effect === "NoExecute"        ? "badge-red" :
                        t.effect === "NoSchedule"       ? "badge-orange" :
                        "badge-yellow"
                      )}
                    >
                      {t.key}{t.value ? `=${t.value}` : ""}:{t.effect}
                    </span>
                  ))}
                </div>
              </section>
            )}
          </>
        )}

        {/* ── PODS TAB ── */}
        {!isLoading && activeTab === "pods" && (
          <section className="space-y-3">
            <div className="relative">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-dark-500" />
              <input
                className="input !pl-8 !py-1.5 text-xs w-full"
                placeholder="Filter pods..."
                value={podSearch}
                onChange={(e) => setPodSearch(e.target.value)}
              />
            </div>
            {!filteredPods.length ? (
              <div className="text-center py-10 text-dark-500 text-xs">
                <Box className="w-8 h-8 mx-auto mb-2 opacity-30" />
                {podSearch ? "No pods match the filter" : "No pods on this node"}
              </div>
            ) : (
              <div className="space-y-1">
                {/* Header */}
                <div className="grid grid-cols-[1fr_60px_50px_60px_50px] gap-2 text-[10px] uppercase tracking-wider text-dark-500 font-medium pb-2 border-b border-dark-700/30 px-1">
                  <span>Pod</span>
                  <span>Status</span>
                  <span>Ready</span>
                  <span>CPU req</span>
                  <span>Age</span>
                </div>
                {filteredPods.map((p) => (
                  <div key={`${p.namespace}/${p.name}`} className="grid grid-cols-[1fr_60px_50px_60px_50px] gap-2 items-center py-2 px-1 rounded-lg hover:bg-dark-800/40">
                    <div className="min-w-0">
                      <span className="text-xs font-mono text-dark-100 truncate block">{p.name}</span>
                      <span className="text-[10px] text-dark-500">{p.namespace}</span>
                    </div>
                    <span className={`badge text-[10px] w-fit ${getStatusStyle(p.status)}`}>{p.status}</span>
                    <span className="text-xs text-dark-400">{p.ready}</span>
                    <span className="text-xs text-dark-400 font-mono">{p.cpu_requested || "—"}</span>
                    <span className="text-xs text-dark-500">{p.age}</span>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {/* ── CONDITIONS TAB ── */}
        {!isLoading && activeTab === "conditions" && (
          <section>
            <h3 className="text-[10px] uppercase tracking-wider text-dark-500 font-semibold mb-3">Node Conditions</h3>
            {!(nd?.conditions ?? []).length ? (
              <div className="text-center py-10 text-dark-500 text-xs">
                <CheckCircle className="w-8 h-8 mx-auto mb-2 opacity-30" />
                No conditions data
              </div>
            ) : (
              <div className="space-y-2">
                {(nd?.conditions ?? []).map((cond) => {
                  const isReady = cond.type === "Ready";
                  const isGood = isReady ? cond.status === "True" : cond.status !== "True";
                  return (
                    <div
                      key={cond.type}
                      className={cn(
                        "rounded-lg border p-2.5 text-xs",
                        isGood ? "bg-success/5 border-success/20" : "bg-danger/5 border-danger/20"
                      )}
                    >
                      <div className="flex items-center gap-1.5">
                        {isGood ? (
                          <CheckCircle className="w-3.5 h-3.5 text-success flex-shrink-0" />
                        ) : (
                          <AlertCircle className="w-3.5 h-3.5 text-danger flex-shrink-0" />
                        )}
                        <span className="font-medium text-dark-200">{cond.type}</span>
                        <span className="ml-auto text-dark-500 text-[10px] font-mono">{cond.status}</span>
                        {cond.reason && (
                          <span className="text-dark-500 text-[10px]">{cond.reason}</span>
                        )}
                      </div>
                      {cond.message && !isGood && (
                        <p className="text-[10px] text-danger/80 mt-1 ml-5 leading-relaxed">{cond.message}</p>
                      )}
                      {cond.last_transition && (
                        <p className="text-[10px] text-dark-600 mt-1 ml-5">{timeAgo(cond.last_transition)}</p>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {/* ── EVENTS TAB ── */}
        {!isLoading && activeTab === "events" && (
          <section>
            <h3 className="text-[10px] uppercase tracking-wider text-dark-500 font-semibold mb-3">Node Events</h3>
            {!(nd?.events ?? []).length ? (
              <div className="text-center py-10 text-dark-500 text-xs">
                <Activity className="w-8 h-8 mx-auto mb-2 opacity-30" />
                No events recorded for this node
              </div>
            ) : (
              <div className="space-y-2">
                {(nd?.events ?? []).map((e, i) => (
                  <div
                    key={i}
                    className={cn(
                      "rounded-lg border p-2.5 text-xs",
                      e.type === "Warning" ? "bg-danger/5 border-danger/20" : "bg-dark-800/40 border-dark-700/30"
                    )}
                  >
                    <div className="flex items-center gap-2 mb-1">
                      <span className={cn(
                        "font-semibold text-[10px] uppercase tracking-wider",
                        e.type === "Warning" ? "text-danger" : "text-dark-500"
                      )}>
                        {e.type}
                      </span>
                      {e.reason && <span className="font-mono text-dark-200">{e.reason}</span>}
                      <span className="ml-auto text-dark-500 flex-shrink-0 font-mono">×{e.count}</span>
                    </div>
                    {e.message && <p className="text-dark-400 leading-relaxed">{e.message}</p>}
                    {e.last_time && <p className="text-[10px] text-dark-600 mt-1">{timeAgo(e.last_time)}</p>}
                  </div>
                ))}
              </div>
            )}
          </section>
        )}
      </div>
    </div>
  );
}

// ─── Allocation Bar ───────────────────────────────────────────────────────────
function AllocationBar({
  label,
  icon: Icon,
  pct,
  requested,
  allocatable,
  used,
}: {
  label: string;
  icon: typeof Cpu;
  pct: number;
  requested: string;
  allocatable: string;
  used?: string | null;
}) {
  const color =
    pct >= 90 ? "bg-danger" : pct >= 70 ? "bg-warning" : "bg-success";
  const textColor =
    pct >= 90 ? "text-danger" : pct >= 70 ? "text-warning" : "text-success";

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between text-xs">
        <div className="flex items-center gap-1.5 text-dark-400">
          <Icon className="w-3.5 h-3.5" />
          <span className="font-medium uppercase tracking-wider text-[10px]">{label}</span>
        </div>
        <div className="flex items-center gap-3 text-[11px]">
          {used && (
            <span className="text-dark-500">
              used <span className="text-dark-300 font-mono">{used}</span>
            </span>
          )}
          <span className="text-dark-500">
            req <span className="text-dark-300 font-mono">{requested}</span>
          </span>
          <span className="text-dark-600">/</span>
          <span className="text-dark-500">
            alloc <span className="text-dark-300 font-mono">{allocatable}</span>
          </span>
          <span className={cn("font-bold text-xs w-12 text-right", textColor)}>
            {pct.toFixed(1)}%
          </span>
        </div>
      </div>
      <div className="h-2 rounded-full bg-dark-700/60 overflow-hidden">
        <div
          className={cn("h-full rounded-full transition-all duration-700", color)}
          style={{ width: `${Math.min(pct, 100)}%` }}
        />
      </div>
    </div>
  );
}

// ─── Resource Table ───────────────────────────────────────────────────────────
function ResourceTable({
  cols,
  rows,
  getStyle,
  onRowClick,
  selectedRowIndex,
}: {
  cols: string[];
  rows: string[][];
  getStyle?: (s: string) => string;
  onRowClick?: (i: number) => void;
  selectedRowIndex?: number;
}) {
  if (!rows.length) {
    return (
      <div className="empty-state !py-10">
        <Box className="empty-icon" />
        <p className="empty-text">No resources found</p>
      </div>
    );
  }
  const gridCols = `repeat(${cols.length}, minmax(0, 1fr))`;
  return (
    <div className="overflow-x-auto">
      <div
        className="gap-2 text-[10px] uppercase tracking-wider text-dark-500 font-medium pb-3 border-b border-dark-700/40 mb-1 px-2"
        style={{ display: "grid", gridTemplateColumns: gridCols }}
      >
        {cols.map((c) => <span key={c}>{c}</span>)}
      </div>
      <div className="space-y-0.5">
        {rows.map((row, i) => (
          <div
            key={i}
            onClick={() => onRowClick?.(i)}
            className={cn(
              "gap-2 items-center py-2.5 px-2 rounded-xl transition-colors",
              onRowClick ? "cursor-pointer hover:bg-dark-800/40" : "",
              selectedRowIndex === i ? "bg-primary-600/10 ring-1 ring-inset ring-primary-500/20" : "",
            )}
            style={{ display: "grid", gridTemplateColumns: gridCols }}
          >
            {row.map((cell, j) =>
              j === 2 && getStyle && cols[2] === "Status" ? (
                <span key={j} className={`badge ${getStyle(cell)} w-fit`}>{cell}</span>
              ) : (
                <span
                  key={j}
                  className={`text-sm truncate ${j === 0 ? "font-mono text-dark-100" : "text-dark-300"}`}
                >
                  {cell}
                </span>
              )
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

// ─── Shared Events List ───────────────────────────────────────────────────────
function EventsList({ events, loading }: { events?: K8sEvent[]; loading?: boolean }) {
  if (loading) return (
    <div className="flex items-center gap-2 text-dark-500 text-xs py-8 justify-center">
      <Loader2 className="w-4 h-4 animate-spin" /> Loading events...
    </div>
  );
  if (!events?.length) return (
    <div className="text-center py-10 text-dark-500 text-xs">
      <Activity className="w-8 h-8 mx-auto mb-2 opacity-30" /> No events recorded
    </div>
  );
  return (
    <div className="space-y-2">
      {events.map((e, i) => (
        <div key={i} className={cn("rounded-lg border p-2.5 text-xs", e.type === "Warning" ? "bg-danger/5 border-danger/20" : "bg-dark-800/40 border-dark-700/30")}>
          <div className="flex items-center gap-2 mb-1">
            <span className={cn("font-semibold text-[10px] uppercase tracking-wider", e.type === "Warning" ? "text-danger" : "text-dark-500")}>{e.type}</span>
            {e.reason && <span className="font-mono text-dark-200">{e.reason}</span>}
            <span className="ml-auto text-dark-500 flex-shrink-0 font-mono">×{e.count}</span>
          </div>
          {e.message && <p className="text-dark-400 leading-relaxed">{e.message}</p>}
          {e.last_time && <p className="text-[10px] text-dark-600 mt-1">{timeAgo(e.last_time)}</p>}
        </div>
      ))}
    </div>
  );
}

// ─── YAML Editor Modal ────────────────────────────────────────────────────────
function YamlEditorModal({
  resourceType,
  resourceName,
  cluster,
  namespace,
  onClose,
  onSaved,
}: {
  resourceType: string;
  resourceName: string;
  cluster: string;
  namespace: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [content, setContent] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const isPod = resourceType === "pod";

  useEffect(() => {
    k8sApi.getResourceYaml(resourceType, resourceName, cluster, namespace)
      .then((r) => {
        try {
          // Pretty-print via js-yaml round-trip
          const parsed = yaml.load(r.data.yaml_content);
          setContent(yaml.dump(parsed, { indent: 2, noRefs: true }));
        } catch {
          setContent(r.data.yaml_content);
        }
      })
      .catch((e) => setError(e?.response?.data?.detail || "Failed to load YAML"))
      .finally(() => setLoading(false));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSave = async () => {
    setSaving(true);
    setError(null);
    try {
      await k8sApi.patchResourceYaml(resourceType, resourceName, content, cluster, namespace);
      toast.success(`${resourceName} updated`);
      onSaved();
    } catch (e: unknown) {
      const msg = (e as { response?: { data?: { detail?: string } } })?.response?.data?.detail || "Save failed";
      setError(msg);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="card w-full max-w-3xl flex flex-col" style={{ maxHeight: "90vh" }} onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-3 flex-shrink-0">
          <div>
            <h2 className="section-title">{isPod ? "View" : "Edit"} YAML</h2>
            <p className="text-xs text-dark-500 font-mono mt-0.5">{resourceType}/{resourceName}</p>
          </div>
          <button onClick={onClose} className="text-dark-400 hover:text-dark-100"><X className="w-5 h-5" /></button>
        </div>
        {isPod && (
          <div className="flex items-center gap-2 bg-warning/5 border border-warning/20 rounded-lg px-3 py-2 mb-3 text-xs text-warning flex-shrink-0">
            <AlertTriangle className="w-3.5 h-3.5 flex-shrink-0" />
            Pods are immutable. Edit the parent Deployment to make changes.
          </div>
        )}
        {error && (
          <p className="text-danger text-xs mb-2 flex-shrink-0 bg-danger/5 border border-danger/20 rounded-lg px-3 py-2">{error}</p>
        )}
        {loading ? (
          <div className="flex items-center justify-center py-16 text-dark-500 text-sm gap-2">
            <Loader2 className="w-5 h-5 animate-spin" /> Loading YAML...
          </div>
        ) : (
          <textarea
            className="input w-full font-mono text-xs leading-relaxed flex-1 resize-none"
            style={{ minHeight: "400px" }}
            value={content}
            onChange={(e) => setContent(e.target.value)}
            readOnly={isPod}
            spellCheck={false}
          />
        )}
        <div className="flex gap-2 justify-end pt-3 flex-shrink-0">
          <button onClick={onClose} className="btn-secondary text-sm !py-2 !px-4">Cancel</button>
          <button
            onClick={handleSave}
            disabled={isPod || saving || loading}
            className="btn-primary text-sm !py-2 !px-4 flex items-center gap-2 disabled:opacity-40"
          >
            {saving && <Loader2 className="w-4 h-4 animate-spin" />}
            {isPod ? "Read-only" : "Save"}
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── ConfigMap Detail Panel ───────────────────────────────────────────────────
type CmTab = "data" | "metadata" | "events";
function ConfigMapDetailPanel({
  cm,
  cluster,
  namespace,
  onClose,
  onEdit,
}: {
  cm: ConfigMap;
  cluster: string;
  namespace: string;
  onClose: () => void;
  onEdit: () => void;
}) {
  const [activeTab, setActiveTab] = useState<CmTab>("data");

  const { data: desc, isLoading } = useQuery({
    queryKey: ["k8sCmDescribe", cm.name, cluster, namespace],
    queryFn: () => k8sApi.describeConfigMap(cm.name, cluster, namespace).then((r) => r.data as ConfigMapDescribe),
    staleTime: 30000,
  });

  return (
    <div className="flex flex-col bg-dark-900/60 border border-dark-700/40 rounded-2xl overflow-hidden h-full">
      <div className="flex items-start justify-between p-4 border-b border-dark-700/40 flex-shrink-0 gap-2">
        <div className="min-w-0 flex-1">
          <span className="text-sm font-mono text-dark-100 truncate block">{cm.name}</span>
          <div className="flex gap-2 mt-1">
            <span className="badge badge-gray text-[10px]">ConfigMap</span>
            <span className="text-[11px] text-dark-500">{cm.age}</span>
          </div>
        </div>
        <div className="flex items-center gap-1.5 flex-shrink-0">
          <button onClick={onEdit} className="btn-secondary text-xs !py-1 !px-2 flex items-center gap-1">
            <FileCode className="w-3 h-3" /> YAML
          </button>
          <button onClick={onClose} className="text-dark-400 hover:text-dark-100 p-1 rounded-lg hover:bg-dark-800">
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>
      <div className="flex border-b border-dark-700/40 flex-shrink-0">
        {(["data", "metadata", "events"] as CmTab[]).map((t) => (
          <button key={t} onClick={() => setActiveTab(t)} className={cn("flex-1 py-2.5 text-xs font-medium transition-all border-b-2 capitalize", activeTab === t ? "text-primary-400 border-primary-500 bg-primary-600/5" : "text-dark-400 hover:text-dark-200 border-transparent")}>
            {t}
          </button>
        ))}
      </div>
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {isLoading && <div className="flex items-center gap-2 text-dark-500 text-xs py-8 justify-center"><Loader2 className="w-4 h-4 animate-spin" /> Loading...</div>}

        {!isLoading && activeTab === "data" && (
          !Object.keys(desc?.data ?? {}).length ? (
            <div className="text-center py-10 text-dark-500 text-xs"><FileText className="w-8 h-8 mx-auto mb-2 opacity-30" />No data entries</div>
          ) : (
            Object.entries(desc?.data ?? {}).map(([k, v]) => (
              <section key={k}>
                <h3 className="text-[10px] uppercase tracking-wider text-dark-500 font-semibold mb-1.5 font-mono">{k}</h3>
                <pre className="bg-dark-950/80 border border-dark-700/30 rounded-lg p-2.5 text-[11px] text-dark-300 font-mono whitespace-pre-wrap leading-relaxed max-h-32 overflow-y-auto">{v}</pre>
              </section>
            ))
          )
        )}

        {!isLoading && activeTab === "metadata" && desc && (
          <>
            <section>
              <h3 className="text-[10px] uppercase tracking-wider text-dark-500 font-semibold mb-2">Labels</h3>
              {!Object.keys(desc.labels).length ? <p className="text-xs text-dark-600">No labels</p> : (
                <div className="flex flex-wrap gap-1.5">
                  {Object.entries(desc.labels).map(([k, v]) => (
                    <span key={k} className="badge badge-gray text-[10px] font-mono">{k}={v}</span>
                  ))}
                </div>
              )}
            </section>
            <section>
              <h3 className="text-[10px] uppercase tracking-wider text-dark-500 font-semibold mb-2">Annotations</h3>
              {!Object.keys(desc.annotations).length ? <p className="text-xs text-dark-600">No annotations</p> : (
                <dl className="space-y-1.5">
                  {Object.entries(desc.annotations).map(([k, v]) => (
                    <div key={k} className="flex gap-2 text-xs">
                      <dt className="text-dark-500 truncate flex-shrink-0 w-1/2 font-mono">{k}</dt>
                      <dd className="text-dark-300 font-mono truncate">{v}</dd>
                    </div>
                  ))}
                </dl>
              )}
            </section>
          </>
        )}

        {!isLoading && activeTab === "events" && <EventsList events={desc?.events} />}
      </div>
    </div>
  );
}

// ─── Deployment Detail Panel ──────────────────────────────────────────────────
type DepTab = "overview" | "pods" | "events";
function DeploymentDetailPanel({
  dep,
  cluster,
  namespace,
  onClose,
  onEdit,
}: {
  dep: Deployment;
  cluster: string;
  namespace: string;
  onClose: () => void;
  onEdit: () => void;
}) {
  const [activeTab, setActiveTab] = useState<DepTab>("overview");

  const { data: desc, isLoading } = useQuery({
    queryKey: ["k8sDepDescribe", dep.name, cluster, namespace],
    queryFn: () => k8sApi.describeDeployment(dep.name, cluster, namespace).then((r) => r.data as DeploymentDescribe),
    staleTime: 30000,
  });

  return (
    <div className="flex flex-col bg-dark-900/60 border border-dark-700/40 rounded-2xl overflow-hidden h-full">
      <div className="flex items-start justify-between p-4 border-b border-dark-700/40 flex-shrink-0 gap-2">
        <div className="min-w-0 flex-1">
          <span className="text-sm font-mono text-dark-100 truncate block">{dep.name}</span>
          <div className="flex gap-2 mt-1">
            <span className={`badge ${getStatusStyle(dep.status)} text-[10px]`}>{dep.status}</span>
            <span className="text-[11px] text-dark-500">{dep.age}</span>
          </div>
        </div>
        <div className="flex items-center gap-1.5 flex-shrink-0">
          <button onClick={onEdit} className="btn-secondary text-xs !py-1 !px-2 flex items-center gap-1">
            <FileCode className="w-3 h-3" /> YAML
          </button>
          <button onClick={onClose} className="text-dark-400 hover:text-dark-100 p-1 rounded-lg hover:bg-dark-800">
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>
      <div className="flex border-b border-dark-700/40 flex-shrink-0">
        {(["overview", "pods", "events"] as DepTab[]).map((t) => (
          <button key={t} onClick={() => setActiveTab(t)} className={cn("flex-1 py-2.5 text-xs font-medium transition-all border-b-2 capitalize", activeTab === t ? "text-primary-400 border-primary-500 bg-primary-600/5" : "text-dark-400 hover:text-dark-200 border-transparent")}>
            {t}
          </button>
        ))}
      </div>
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {isLoading && <div className="flex items-center gap-2 text-dark-500 text-xs py-8 justify-center"><Loader2 className="w-4 h-4 animate-spin" /> Loading...</div>}

        {!isLoading && activeTab === "overview" && desc && (
          <>
            <section>
              <h3 className="text-[10px] uppercase tracking-wider text-dark-500 font-semibold mb-2">Replicas</h3>
              <div className="grid grid-cols-4 gap-2">
                {[["Desired", desc.replicas], ["Ready", desc.ready_replicas], ["Available", desc.available_replicas], ["Updated", desc.updated_replicas]].map(([label, val]) => (
                  <div key={String(label)} className="rounded-lg bg-dark-800/50 border border-dark-700/30 p-2.5 text-center">
                    <p className="text-lg font-bold text-dark-100">{val}</p>
                    <p className="text-[10px] text-dark-500 mt-0.5">{label}</p>
                  </div>
                ))}
              </div>
            </section>
            <section>
              <h3 className="text-[10px] uppercase tracking-wider text-dark-500 font-semibold mb-2">Strategy</h3>
              <div className="flex flex-wrap gap-1.5">
                <span className="badge badge-blue text-[10px]">{desc.strategy}</span>
                {desc.max_surge && <span className="text-[10px] text-dark-400">surge: <span className="text-dark-200 font-mono">{desc.max_surge}</span></span>}
                {desc.max_unavailable && <span className="text-[10px] text-dark-400">unavailable: <span className="text-dark-200 font-mono">{desc.max_unavailable}</span></span>}
              </div>
            </section>
            {Object.keys(desc.selector).length > 0 && (
              <section>
                <h3 className="text-[10px] uppercase tracking-wider text-dark-500 font-semibold mb-2">Selector</h3>
                <div className="flex flex-wrap gap-1.5">
                  {Object.entries(desc.selector).map(([k, v]) => (
                    <span key={k} className="badge badge-gray text-[10px] font-mono">{k}={v}</span>
                  ))}
                </div>
              </section>
            )}
            {desc.conditions.length > 0 && (
              <section>
                <h3 className="text-[10px] uppercase tracking-wider text-dark-500 font-semibold mb-2">Conditions</h3>
                <div className="space-y-1.5">
                  {desc.conditions.map((c) => (
                    <div key={c.type} className={cn("rounded-lg border p-2.5 text-xs", c.status === "True" ? "bg-success/5 border-success/20" : "bg-danger/5 border-danger/20")}>
                      <div className="flex items-center gap-1.5">
                        {c.status === "True" ? <CheckCircle className="w-3.5 h-3.5 text-success flex-shrink-0" /> : <AlertCircle className="w-3.5 h-3.5 text-danger flex-shrink-0" />}
                        <span className="font-medium text-dark-200">{c.type}</span>
                        {c.reason && <span className="ml-auto text-dark-500 text-[10px]">{c.reason}</span>}
                      </div>
                      {c.message && c.status !== "True" && <p className="text-[10px] text-danger/80 mt-1 ml-5 leading-relaxed">{c.message}</p>}
                    </div>
                  ))}
                </div>
              </section>
            )}
          </>
        )}

        {!isLoading && activeTab === "pods" && (
          !desc?.pods.length ? (
            <div className="text-center py-10 text-dark-500 text-xs"><Box className="w-8 h-8 mx-auto mb-2 opacity-30" />No pods</div>
          ) : (
            <div className="space-y-1">
              <div className="grid grid-cols-[1fr_70px_50px_50px] gap-2 text-[10px] uppercase tracking-wider text-dark-500 font-medium pb-2 border-b border-dark-700/30 px-1">
                <span>Pod</span><span>Status</span><span>Ready</span><span>Age</span>
              </div>
              {(desc?.pods ?? []).map((p) => (
                <div key={p.name} className="grid grid-cols-[1fr_70px_50px_50px] gap-2 items-center py-2 px-1 rounded-lg hover:bg-dark-800/40">
                  <span className="text-xs font-mono text-dark-100 truncate">{p.name}</span>
                  <span className={`badge text-[10px] w-fit ${getStatusStyle(p.status)}`}>{p.status}</span>
                  <span className="text-xs text-dark-400">{p.ready}</span>
                  <span className="text-xs text-dark-500">{p.age}</span>
                </div>
              ))}
            </div>
          )
        )}

        {!isLoading && activeTab === "events" && <EventsList events={desc?.events} />}
      </div>
    </div>
  );
}

// ─── Service Detail Panel ─────────────────────────────────────────────────────
type SvcTab = "overview" | "endpoints" | "events";
function ServiceDetailPanel({
  svc,
  cluster,
  namespace,
  onClose,
  onEdit,
}: {
  svc: Service;
  cluster: string;
  namespace: string;
  onClose: () => void;
  onEdit: () => void;
}) {
  const [activeTab, setActiveTab] = useState<SvcTab>("overview");

  const { data: desc, isLoading } = useQuery({
    queryKey: ["k8sSvcDescribe", svc.name, cluster, namespace],
    queryFn: () => k8sApi.describeService(svc.name, cluster, namespace).then((r) => r.data as ServiceDescribe),
    staleTime: 30000,
  });

  return (
    <div className="flex flex-col bg-dark-900/60 border border-dark-700/40 rounded-2xl overflow-hidden h-full">
      <div className="flex items-start justify-between p-4 border-b border-dark-700/40 flex-shrink-0 gap-2">
        <div className="min-w-0 flex-1">
          <span className="text-sm font-mono text-dark-100 truncate block">{svc.name}</span>
          <div className="flex gap-2 mt-1">
            <span className="badge badge-blue text-[10px]">{svc.type}</span>
            <span className="text-[11px] text-dark-500">{svc.age}</span>
          </div>
        </div>
        <div className="flex items-center gap-1.5 flex-shrink-0">
          <button onClick={onEdit} className="btn-secondary text-xs !py-1 !px-2 flex items-center gap-1">
            <FileCode className="w-3 h-3" /> YAML
          </button>
          <button onClick={onClose} className="text-dark-400 hover:text-dark-100 p-1 rounded-lg hover:bg-dark-800">
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>
      <div className="flex border-b border-dark-700/40 flex-shrink-0">
        {(["overview", "endpoints", "events"] as SvcTab[]).map((t) => (
          <button key={t} onClick={() => setActiveTab(t)} className={cn("flex-1 py-2.5 text-xs font-medium transition-all border-b-2 capitalize", activeTab === t ? "text-primary-400 border-primary-500 bg-primary-600/5" : "text-dark-400 hover:text-dark-200 border-transparent")}>
            {t}
          </button>
        ))}
      </div>
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {isLoading && <div className="flex items-center gap-2 text-dark-500 text-xs py-8 justify-center"><Loader2 className="w-4 h-4 animate-spin" /> Loading...</div>}

        {!isLoading && activeTab === "overview" && desc && (
          <>
            <section>
              <h3 className="text-[10px] uppercase tracking-wider text-dark-500 font-semibold mb-2">IPs</h3>
              <dl className="space-y-1.5">
                {([
                  desc.cluster_ip ? ["Cluster IP", desc.cluster_ip] : null,
                  desc.load_balancer_ip ? ["Load Balancer", desc.load_balancer_ip] : null,
                  desc.external_ips.length ? ["External IPs", desc.external_ips.join(", ")] : null,
                ] as ([string, string] | null)[]).filter((x): x is [string, string] => x !== null).map(([k, v]) => (
                  <div key={k} className="flex gap-2 text-xs">
                    <dt className="text-dark-500 w-24 flex-shrink-0">{k}</dt>
                    <dd className="text-dark-200 font-mono">{v}</dd>
                  </div>
                ))}
              </dl>
            </section>
            {desc.ports.length > 0 && (
              <section>
                <h3 className="text-[10px] uppercase tracking-wider text-dark-500 font-semibold mb-2">Ports</h3>
                <div className="space-y-1">
                  <div className="grid grid-cols-4 gap-2 text-[10px] uppercase tracking-wider text-dark-500 font-medium pb-1.5 border-b border-dark-700/30 px-1">
                    <span>Port</span><span>Protocol</span><span>Target</span><span>NodePort</span>
                  </div>
                  {desc.ports.map((p, i) => (
                    <div key={i} className="grid grid-cols-4 gap-2 text-xs px-1 py-1.5">
                      <span className="font-mono text-dark-200">{p.port}{p.name ? ` (${p.name})` : ""}</span>
                      <span className="badge badge-gray w-fit text-[10px]">{p.protocol}</span>
                      <span className="font-mono text-dark-300">{p.target_port}</span>
                      <span className="text-dark-400">{p.node_port ?? "—"}</span>
                    </div>
                  ))}
                </div>
              </section>
            )}
            {Object.keys(desc.selector).length > 0 && (
              <section>
                <h3 className="text-[10px] uppercase tracking-wider text-dark-500 font-semibold mb-2">Selector</h3>
                <div className="flex flex-wrap gap-1.5">
                  {Object.entries(desc.selector).map(([k, v]) => (
                    <span key={k} className="badge badge-gray text-[10px] font-mono">{k}={v}</span>
                  ))}
                </div>
              </section>
            )}
          </>
        )}

        {!isLoading && activeTab === "endpoints" && (
          !desc?.endpoints.length ? (
            <div className="text-center py-10 text-dark-500 text-xs">
              <Network className="w-8 h-8 mx-auto mb-2 opacity-30" />
              No endpoints — selector may not match any pods.
            </div>
          ) : (
            <div className="space-y-1">
              <div className="grid grid-cols-3 gap-2 text-[10px] uppercase tracking-wider text-dark-500 font-medium pb-2 border-b border-dark-700/30 px-1">
                <span>IP</span><span>Port</span><span>Node</span>
              </div>
              {(desc?.endpoints ?? []).map((ep, i) => (
                <div key={i} className="grid grid-cols-3 gap-2 items-center py-1.5 px-1 rounded-lg hover:bg-dark-800/40 text-xs">
                  <span className="font-mono text-dark-200">{ep.ip}</span>
                  <span className="text-dark-400">{ep.port ?? "—"}</span>
                  <span className="text-dark-500 truncate">{ep.node ?? "—"}</span>
                </div>
              ))}
            </div>
          )
        )}

        {!isLoading && activeTab === "events" && <EventsList events={desc?.events} />}
      </div>
    </div>
  );
}

// ─── Ingress Detail Panel ─────────────────────────────────────────────────────
type IngTab = "rules" | "tls" | "events";
function IngressDetailPanel({
  ing,
  cluster,
  namespace,
  onClose,
  onEdit,
}: {
  ing: Ingress;
  cluster: string;
  namespace: string;
  onClose: () => void;
  onEdit: () => void;
}) {
  const [activeTab, setActiveTab] = useState<IngTab>("rules");

  const { data: desc, isLoading } = useQuery({
    queryKey: ["k8sIngDescribe", ing.name, cluster, namespace],
    queryFn: () => k8sApi.describeIngress(ing.name, cluster, namespace).then((r) => r.data as IngressDescribe),
    staleTime: 30000,
  });

  return (
    <div className="flex flex-col bg-dark-900/60 border border-dark-700/40 rounded-2xl overflow-hidden h-full">
      <div className="flex items-start justify-between p-4 border-b border-dark-700/40 flex-shrink-0 gap-2">
        <div className="min-w-0 flex-1">
          <span className="text-sm font-mono text-dark-100 truncate block">{ing.name}</span>
          <div className="flex gap-2 mt-1">
            <span className="badge badge-gray text-[10px]">{ing.hosts || "no hosts"}</span>
            <span className="text-[11px] text-dark-500">{ing.age}</span>
          </div>
        </div>
        <div className="flex items-center gap-1.5 flex-shrink-0">
          <button onClick={onEdit} className="btn-secondary text-xs !py-1 !px-2 flex items-center gap-1">
            <FileCode className="w-3 h-3" /> YAML
          </button>
          <button onClick={onClose} className="text-dark-400 hover:text-dark-100 p-1 rounded-lg hover:bg-dark-800">
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>
      <div className="flex border-b border-dark-700/40 flex-shrink-0">
        {(["rules", "tls", "events"] as IngTab[]).map((t) => (
          <button key={t} onClick={() => setActiveTab(t)} className={cn("flex-1 py-2.5 text-xs font-medium transition-all border-b-2 capitalize", activeTab === t ? "text-primary-400 border-primary-500 bg-primary-600/5" : "text-dark-400 hover:text-dark-200 border-transparent")}>
            {t}
          </button>
        ))}
      </div>
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {isLoading && <div className="flex items-center gap-2 text-dark-500 text-xs py-8 justify-center"><Loader2 className="w-4 h-4 animate-spin" /> Loading...</div>}

        {!isLoading && activeTab === "rules" && (
          !desc?.rules.length ? (
            <div className="text-center py-10 text-dark-500 text-xs"><Globe className="w-8 h-8 mx-auto mb-2 opacity-30" />No rules defined</div>
          ) : (
            desc?.rules.map((rule, i) => (
              <section key={i}>
                <h3 className="text-[10px] uppercase tracking-wider text-dark-500 font-semibold mb-2 flex items-center gap-1.5">
                  <Globe className="w-3 h-3" />
                  {rule.host || "*"}
                </h3>
                <div className="space-y-1 bg-dark-800/40 border border-dark-700/30 rounded-lg overflow-hidden">
                  <div className="grid grid-cols-[1fr_80px_1fr_60px] gap-2 text-[10px] uppercase tracking-wider text-dark-500 font-medium py-2 px-3 border-b border-dark-700/20">
                    <span>Path</span><span>Type</span><span>Service</span><span>Port</span>
                  </div>
                  {rule.paths.map((p, j) => (
                    <div key={j} className="grid grid-cols-[1fr_80px_1fr_60px] gap-2 items-center py-2 px-3 text-xs hover:bg-dark-800/40">
                      <span className="font-mono text-dark-200">{p.path || "/"}</span>
                      <span className="text-dark-400">{p.path_type}</span>
                      <span className="font-mono text-dark-300 truncate">{p.backend_service}</span>
                      <span className="text-dark-400">{p.backend_port}</span>
                    </div>
                  ))}
                </div>
              </section>
            ))
          )
        )}

        {!isLoading && activeTab === "tls" && (
          !desc?.tls.length ? (
            <div className="text-center py-10 text-dark-500 text-xs"><Lock className="w-8 h-8 mx-auto mb-2 opacity-30" />No TLS configured</div>
          ) : (
            <div className="space-y-3">
              {desc?.tls.map((t, i) => (
                <div key={i} className="rounded-lg bg-dark-800/50 border border-dark-700/30 p-3">
                  <div className="flex items-center gap-1.5 mb-2">
                    <Lock className="w-3.5 h-3.5 text-success" />
                    <span className="text-xs font-mono text-dark-300">{t.secret_name || "—"}</span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {t.hosts.map((h) => <span key={h} className="badge badge-green text-[10px]">{h}</span>)}
                  </div>
                </div>
              ))}
            </div>
          )
        )}

        {!isLoading && activeTab === "events" && <EventsList events={desc?.events} />}
      </div>
    </div>
  );
}

// ─── Main Page ────────────────────────────────────────────────────────────────
export default function KubernetesPage() {
  const user = useRequireFeature("kubernetes");
  const queryClient = useQueryClient();
  const [selectedContext, setSelectedContext] = useState("");
  const [selectedNamespace, setSelectedNamespace] = useState("default");
  const [activeTab, setActiveTab] = useState<TabId>("pods");
  const [selectedPod, setSelectedPod] = useState<Pod | null>(null);
  const [selectedNode, setSelectedNode] = useState<K8sNode | null>(null);
  const [selectedDeployment, setSelectedDeployment] = useState<Deployment | null>(null);
  const [selectedService, setSelectedService] = useState<Service | null>(null);
  const [selectedIngress, setSelectedIngress] = useState<Ingress | null>(null);
  const [selectedConfigMap, setSelectedConfigMap] = useState<ConfigMap | null>(null);
  const [yamlEditor, setYamlEditor] = useState<{ resourceType: string; resourceName: string } | null>(null);
  const [shellPod, setShellPod] = useState<Pod | null>(null);
  const [deleteConfirm, setDeleteConfirm] = useState<{ open: boolean; pod: Pod | null }>({ open: false, pod: null });
  const [podSearch, setPodSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "healthy" | "unhealthy">("all");
  const [showIncidentModal, setShowIncidentModal] = useState(false);
  const [incidentTitle, setIncidentTitle] = useState("");
  const [incidentDesc, setIncidentDesc] = useState("");
  const [incidentSev, setIncidentSev] = useState("high");

  const { data: clusterData, isLoading: loadingClusters } = useQuery<{ clusters: K8sClusterInfo[]; current_context?: string }>({
    queryKey: ["k8sClusters"],
    queryFn: () => k8sApi.getClusters().then((r) => r.data),
    enabled: !!user,
  });

  useEffect(() => {
    if (clusterData?.clusters?.length && !selectedContext) {
      const cur = clusterData.clusters.find((c) => c.is_current);
      setSelectedContext(cur?.context || clusterData.clusters[0].context);
    }
  }, [clusterData, selectedContext]);

  const selectedCluster = clusterData?.clusters?.find((c) => c.context === selectedContext);
  const selectedClusterDisplay = selectedCluster?.name || selectedContext;

  const { data: namespaces } = useQuery({
    queryKey: ["k8sNamespaces", selectedContext],
    queryFn: () => k8sApi.getNamespaces(selectedContext).then((r) => r.data),
    enabled: !!selectedContext,
  });

  const { data: overview, refetch: refetchOverview } = useQuery<Overview>({
    queryKey: ["k8sOverview", selectedContext, selectedNamespace],
    queryFn: () => k8sApi.overview(selectedContext, selectedNamespace).then((r) => r.data),
    enabled: !!selectedContext && !!selectedNamespace,
    refetchInterval: 30000,
  });

  const { data: podData, isLoading: loadingPods, refetch: refetchPods } = useQuery({
    queryKey: ["k8sPods", selectedContext, selectedNamespace],
    queryFn: () => k8sApi.getPods(selectedContext, selectedNamespace).then((r) => r.data),
    enabled: !!selectedContext && !!selectedNamespace && activeTab === "pods",
    refetchInterval: 30000,
  });

  const { data: deployments, isLoading: loadingDeployments } = useQuery({
    queryKey: ["k8sDeployments", selectedContext, selectedNamespace],
    queryFn: () => k8sApi.deployments(selectedContext, selectedNamespace).then((r) => r.data),
    enabled: !!selectedContext && activeTab === "deployments",
  });

  const { data: services, isLoading: loadingServices } = useQuery({
    queryKey: ["k8sServices", selectedContext, selectedNamespace],
    queryFn: () => k8sApi.services(selectedContext, selectedNamespace).then((r) => r.data),
    enabled: !!selectedContext && activeTab === "services",
  });

  const { data: statefulsets, isLoading: loadingSts } = useQuery({
    queryKey: ["k8sSts", selectedContext, selectedNamespace],
    queryFn: () => k8sApi.statefulsets(selectedContext, selectedNamespace).then((r) => r.data),
    enabled: !!selectedContext && activeTab === "statefulsets",
  });

  const { data: daemonsets, isLoading: loadingDs } = useQuery({
    queryKey: ["k8sDs", selectedContext, selectedNamespace],
    queryFn: () => k8sApi.daemonsets(selectedContext, selectedNamespace).then((r) => r.data),
    enabled: !!selectedContext && activeTab === "daemonsets",
  });

  const { data: ingresses, isLoading: loadingIngress } = useQuery({
    queryKey: ["k8sIngress", selectedContext, selectedNamespace],
    queryFn: () => k8sApi.ingresses(selectedContext, selectedNamespace).then((r) => r.data),
    enabled: !!selectedContext && activeTab === "ingresses",
  });

  const { data: configMaps, isLoading: loadingCMs } = useQuery({
    queryKey: ["k8sCMs", selectedContext, selectedNamespace],
    queryFn: () => k8sApi.configMaps(selectedContext, selectedNamespace).then((r) => r.data as ConfigMap[]),
    enabled: !!selectedContext && activeTab === "configmaps",
  });

  // Nodes & cluster resources — cluster-scoped (not namespace-scoped)
  const { data: nodes, isLoading: loadingNodes } = useQuery({
    queryKey: ["k8sNodes", selectedContext],
    queryFn: () => k8sApi.getNodes(selectedContext).then((r) => r.data as K8sNode[]),
    enabled: !!selectedContext && activeTab === "nodes",
    staleTime: 30000,
  });

  const { data: clusterRes } = useQuery({
    queryKey: ["k8sClusterResources", selectedContext],
    queryFn: () => k8sApi.getClusterResources(selectedContext).then((r) => r.data as ClusterResources),
    enabled: !!selectedContext,
    staleTime: 30000,
    refetchInterval: 60000,
  });

  const scanMutation = useMutation({
    mutationFn: () => k8sApi.scan(selectedContext, selectedNamespace),
    onSuccess: (res) => {
      const d = res.data;
      if (d.incidents_created > 0) {
        toast.success(`Created ${d.incidents_created} incident(s) with full pod diagnostics`);
        queryClient.invalidateQueries({ queryKey: ["incidents"] });
      } else if (d.failing_pods?.length > 0) {
        toast.success("Incidents already exist for failing pods");
      } else {
        toast.success("All pods healthy!");
      }
    },
    onError: () => toast.error("Scan failed"),
  });

  const createIncidentMutation = useMutation({
    mutationFn: (data: { title: string; description: string; severity: string }) =>
      incidentsApi.create(data),
    onSuccess: () => {
      toast.success("Incident created");
      setShowIncidentModal(false);
      queryClient.invalidateQueries({ queryKey: ["incidents"] });
    },
    onError: () => toast.error("Failed to create incident"),
  });

  const deletePodMutation = useMutation({
    mutationFn: (pod: Pod) => k8sApi.deletePod(pod.name, selectedContext, selectedNamespace),
    onSuccess: (_, pod) => {
      toast.success(`Pod ${pod.name} deleted`);
      setDeleteConfirm({ open: false, pod: null });
      setSelectedPod(null);
      queryClient.invalidateQueries({ queryKey: ["k8sPods", selectedContext, selectedNamespace] });
    },
    onError: () => toast.error("Failed to delete pod"),
  });

  // Clear side panels when tab changes
  useEffect(() => {
    setSelectedDeployment(null);
    setSelectedService(null);
    setSelectedIngress(null);
    setSelectedConfigMap(null);
  }, [activeTab]);

  const refreshAll = () => {
    refetchOverview();
    refetchPods();
    queryClient.invalidateQueries({ queryKey: ["k8sDeployments"] });
    queryClient.invalidateQueries({ queryKey: ["k8sServices"] });
  };

  const openIncidentModal = (pod: Pod) => {
    setIncidentTitle(`[K8s] Pod ${pod.name} — ${pod.status}`);
    setIncidentDesc(
      `## Pod Info\n- Cluster: ${selectedContext || "current"}\n- Namespace: ${selectedNamespace}\n- Pod: ${pod.name}\n- Status: ${pod.status}\n- Phase: ${pod.phase}\n- Ready: ${pod.ready}\n- Restarts: ${pod.restarts}\n- Node: ${pod.node || "N/A"}\n- IP: ${pod.ip || "N/A"}`
    );
    setIncidentSev(
      pod.restarts > 10 || ["CrashLoopBackOff", "OOMKilled"].includes(pod.status) ? "critical" : "high"
    );
    setShowIncidentModal(true);
  };

  const allPods: Pod[] = podData?.pods ?? [];
  const filteredPods = allPods.filter((pod) => {
    const nameMatch = !podSearch || pod.name.toLowerCase().includes(podSearch.toLowerCase());
    const statusMatch =
      statusFilter === "all" ||
      (statusFilter === "healthy" && pod.is_healthy) ||
      (statusFilter === "unhealthy" && !pod.is_healthy);
    return nameMatch && statusMatch;
  });

  const unhealthyCount = allPods.filter((p) => !p.is_healthy).length;
  const healthPct = overview
    ? Math.round(((overview.pods_total - overview.pods_unhealthy) / Math.max(overview.pods_total, 1)) * 100)
    : 100;

  const tabLoading =
    (activeTab === "pods" && loadingPods) ||
    (activeTab === "deployments" && loadingDeployments) ||
    (activeTab === "services" && loadingServices) ||
    (activeTab === "statefulsets" && loadingSts) ||
    (activeTab === "daemonsets" && loadingDs) ||
    (activeTab === "ingresses" && loadingIngress) ||
    (activeTab === "configmaps" && loadingCMs) ||
    (activeTab === "nodes" && loadingNodes);

  const anyPanelOpen = !!(selectedPod || selectedNode || selectedDeployment || selectedService || selectedIngress || selectedConfigMap);

  const nodesNotReady = (nodes ?? []).filter((n) => n.status === "NotReady").length;

  return (
    <PageLayout>
      <div className={shellPod ? "pb-80" : ""}>
      {/* ── Header ── */}
      <div className="page-header flex items-center justify-between mb-5">
        <div>
          <h1 className="page-title">Kubernetes</h1>
          <p className="page-subtitle flex items-center gap-2">
            <span className={cn("w-1.5 h-1.5 rounded-full", unhealthyCount > 0 ? "bg-danger animate-pulse" : "bg-success")} />
            <span className="text-primary-400 font-medium">{selectedClusterDisplay || "—"}</span>
            {overview && <span>· {overview.namespace}</span>}
          </p>
        </div>
        <div className="flex gap-2">
          <button onClick={refreshAll} className="btn-secondary flex items-center gap-2 text-sm">
            <RefreshCw className="w-4 h-4" /> Refresh
          </button>
          <button
            onClick={() => scanMutation.mutate()}
            disabled={scanMutation.isPending}
            className="btn-primary flex items-center gap-2 text-sm"
          >
            {scanMutation.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Scan className="w-4 h-4" />}
            Scan & Create Incidents
          </button>
        </div>
      </div>

      {/* ── Cluster / Namespace selectors ── */}
      <div className="flex flex-wrap gap-4 mb-5">
        <div className="min-w-[220px] flex-1 max-w-xs">
          <label className="block text-[10px] uppercase tracking-wider text-dark-500 font-medium mb-1.5">Cluster</label>
          <select
            className="input"
            value={selectedContext}
            onChange={(e) => {
              setSelectedContext(e.target.value);
              setSelectedNamespace("default");
              setSelectedPod(null);
              setSelectedNode(null);
              setSelectedDeployment(null);
              setSelectedService(null);
              setSelectedIngress(null);
              setSelectedConfigMap(null);
            }}
          >
            {loadingClusters && <option>Loading...</option>}
            {!clusterData?.clusters?.length && <option value="">No clusters found</option>}
            {clusterData?.clusters?.map((c) => {
              const providerTag = c.provider === "eks" ? "[EKS] " : c.provider === "aks" ? "[AKS] " : c.provider === "gke" ? "[GKE] " : "";
              return (
                <option key={c.context} value={c.context}>
                  {providerTag}{c.name}{c.is_current ? " (current)" : ""}
                </option>
              );
            })}
          </select>
        </div>
        <div className="w-52">
          <label className="block text-[10px] uppercase tracking-wider text-dark-500 font-medium mb-1.5">Namespace</label>
          <select
            className="input"
            value={selectedNamespace}
            onChange={(e) => { setSelectedNamespace(e.target.value); setSelectedPod(null); setSelectedNode(null); setSelectedDeployment(null); setSelectedService(null); setSelectedIngress(null); setSelectedConfigMap(null); }}
          >
            {namespaces?.map((ns: { name: string }) => (
              <option key={ns.name} value={ns.name}>{ns.name}</option>
            ))}
          </select>
        </div>
      </div>

      {/* ── Cluster connection error banner ── */}
      {overview?.error && (
        <div className={cn(
          "flex items-start gap-3 rounded-xl border px-4 py-3 mb-5 text-sm",
          overview.error_type === "auth"
            ? "bg-warning/5 border-warning/30 text-warning"
            : "bg-danger/5 border-danger/30 text-danger"
        )}>
          <AlertTriangle className="w-4 h-4 mt-0.5 flex-shrink-0" />
          <div>
            <p className="font-semibold">
              {overview.error_type === "auth" ? "Authentication error" : "Cluster unreachable"}
              {selectedCluster?.provider && selectedCluster.provider !== "generic" && (
                <span className="ml-2 text-[10px] uppercase tracking-wider opacity-70 font-mono">
                  {selectedCluster.provider.toUpperCase()}
                </span>
              )}
            </p>
            <p className="text-xs opacity-80 mt-0.5">{overview.error}</p>
            {overview.error_type === "auth" && (
              <p className="text-xs opacity-60 mt-1">
                {selectedCluster?.provider === "aks"
                  ? "Make sure kubelogin is installed and you are logged in with 'az login'."
                  : selectedCluster?.provider === "gke"
                  ? "Make sure gke-gcloud-auth-plugin is installed and 'gcloud auth login' has been run."
                  : "Check that your credentials and kubeconfig context are valid."}
              </p>
            )}
            {overview.error_type === "network" && (
              <p className="text-xs opacity-60 mt-1">
                The API server at this address is not reachable. The cluster may be private or on a restricted network.
              </p>
            )}
          </div>
        </div>
      )}

      {/* ── Overview cards ── */}
      {overview && !overview.error && (
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3 mb-5">
          {/* Pods card with health bar */}
          <div className="rounded-xl bg-dark-900/50 border border-dark-700/30 p-3">
            <p className="text-[10px] uppercase tracking-wider text-dark-500">Pods</p>
            <p className="text-xl font-bold mt-0.5 text-info">{overview.pods_total}</p>
            <div className="mt-2 h-1 rounded-full bg-dark-700/50 overflow-hidden">
              <div
                className="h-full rounded-full transition-all duration-500"
                style={{
                  width: `${healthPct}%`,
                  backgroundColor:
                    healthPct === 100
                      ? "rgb(34 197 94)"
                      : healthPct < 50
                      ? "rgb(239 68 68)"
                      : "rgb(234 179 8)",
                }}
              />
            </div>
            <p className="text-[10px] text-dark-500 mt-1">{healthPct}% healthy</p>
          </div>
          {[
            { label: "Deployments", value: overview.deployments, color: "text-primary-400" },
            { label: "Services", value: overview.services, color: "text-cpurple" },
            { label: "StatefulSets", value: overview.statefulsets, color: "text-ccyan" },
            { label: "DaemonSets", value: overview.daemonsets, color: "text-warning" },
            { label: "Ingress", value: overview.ingresses, color: "text-corange" },
          ].map((s) => (
            <div key={s.label} className="rounded-xl bg-dark-900/50 border border-dark-700/30 p-3">
              <p className="text-[10px] uppercase tracking-wider text-dark-500">{s.label}</p>
              <p className={`text-xl font-bold mt-0.5 ${s.color}`}>{s.value}</p>
            </div>
          ))}
          {/* Nodes card — always shown, filled from clusterRes */}
          <div
            className={cn(
              "rounded-xl bg-dark-900/50 border p-3 cursor-pointer transition-all",
              nodesNotReady > 0 ? "border-danger/30 bg-danger/5" : "border-dark-700/30 hover:border-dark-600"
            )}
            onClick={() => setActiveTab("nodes")}
          >
            <p className="text-[10px] uppercase tracking-wider text-dark-500">Nodes</p>
            <p className={cn("text-xl font-bold mt-0.5", nodesNotReady > 0 ? "text-danger" : "text-primary-400")}>
              {clusterRes ? `${clusterRes.nodes_ready}/${clusterRes.nodes_total}` : "—"}
            </p>
            {nodesNotReady > 0 && (
              <p className="text-[10px] text-danger/80 mt-0.5">{nodesNotReady} not ready</p>
            )}
            {!nodesNotReady && clusterRes && (
              <p className="text-[10px] text-dark-500 mt-0.5">all ready</p>
            )}
          </div>
        </div>
      )}

      {/* ── Tabs with counts ── */}
      <div className="flex flex-wrap gap-1 mb-4 p-1 bg-dark-900/50 border border-dark-700/30 rounded-xl w-fit">
        {TABS.map((tab) => {
          const Icon = tab.icon;
          const count =
            tab.id === "pods" ? allPods.length :
            tab.id === "deployments" ? (deployments as unknown[])?.length :
            tab.id === "services" ? (services as unknown[])?.length :
            tab.id === "statefulsets" ? (statefulsets as unknown[])?.length :
            tab.id === "daemonsets" ? (daemonsets as unknown[])?.length :
            tab.id === "ingresses" ? (ingresses as unknown[])?.length :
            tab.id === "configmaps" ? (configMaps as unknown[])?.length :
            tab.id === "nodes" ? clusterRes?.nodes_total :
            undefined;
          const hasAlert =
            (tab.id === "pods" && unhealthyCount > 0) ||
            (tab.id === "nodes" && nodesNotReady > 0);
          const alertCount =
            tab.id === "pods" ? unhealthyCount :
            tab.id === "nodes" ? nodesNotReady : 0;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={cn(
                "flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm font-medium transition-all",
                activeTab === tab.id
                  ? "bg-primary-600/20 text-primary-400"
                  : "text-dark-400 hover:text-dark-200 hover:bg-dark-800/50"
              )}
            >
              <Icon className="w-3.5 h-3.5" />
              {tab.label}
              {count != null && (
                <span className={cn(
                  "text-[10px] font-bold rounded-full px-1.5 py-0.5 min-w-[18px] text-center leading-none",
                  hasAlert
                    ? "bg-danger/20 text-danger"
                    : "bg-dark-700/60 text-dark-400"
                )}>
                  {hasAlert ? alertCount : count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* ── Main content + detail panel ── */}
      <div className={cn("flex gap-4", anyPanelOpen ? "items-start" : "")}>
        {/* Table card */}
        <div className={cn("card min-w-0", anyPanelOpen ? "flex-1" : "w-full")}>
          {/* Pod search/filter bar */}
          {activeTab === "pods" && (
            <div className="flex gap-2 mb-4">
              <div className="relative flex-1">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-dark-500" />
                <input
                  className="input !pl-9 text-sm"
                  placeholder="Filter pods by name..."
                  value={podSearch}
                  onChange={(e) => setPodSearch(e.target.value)}
                />
              </div>
              <select
                className="input w-44 text-sm"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
              >
                <option value="all">All pods</option>
                <option value="unhealthy">Unhealthy only</option>
                <option value="healthy">Healthy only</option>
              </select>
              {(podSearch || statusFilter !== "all") && (
                <button
                  onClick={() => { setPodSearch(""); setStatusFilter("all"); }}
                  className="btn-secondary text-sm !py-2 !px-3"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          )}

          {tabLoading ? (
            <TableRowsSkeleton rows={6} />
          ) : activeTab === "pods" ? (
            !filteredPods.length ? (
              <div className="empty-state">
                <Box className="empty-icon" />
                <p className="empty-text">
                  {podSearch || statusFilter !== "all"
                    ? "No pods match the current filter"
                    : "No pods in this namespace"}
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <div
                  className={cn(
                    "grid gap-2 text-[10px] uppercase tracking-wider text-dark-500 font-medium pb-3 border-b border-dark-700/40 mb-1 px-2",
                    anyPanelOpen
                      ? "grid-cols-[1fr_100px_60px_60px_50px]"
                      : "grid-cols-[1fr_110px_70px_70px_110px_60px]"
                  )}
                >
                  <span>Pod</span>
                  <span>Status</span>
                  <span>Ready</span>
                  <span>Restarts</span>
                  {!selectedPod && <span>Node</span>}
                  <span>Age</span>
                </div>
                <div className="space-y-0.5">
                  {filteredPods.map((pod) => (
                    <div
                      key={pod.name}
                      onClick={() => setSelectedPod(pod)}
                      className={cn(
                        "grid gap-2 items-center py-2.5 px-2 rounded-xl cursor-pointer transition-all",
                        anyPanelOpen
                          ? "grid-cols-[1fr_100px_60px_60px_50px]"
                          : "grid-cols-[1fr_110px_70px_70px_110px_60px]",
                        selectedPod?.name === pod.name
                          ? "bg-primary-600/10 ring-1 ring-primary-500/20"
                          : "hover:bg-dark-800/50",
                        !pod.is_healthy && selectedPod?.name !== pod.name && "bg-danger/[0.03]"
                      )}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <div className={cn(
                          "w-2 h-2 rounded-full flex-shrink-0",
                          pod.is_healthy ? "bg-success" : "bg-danger animate-pulse"
                        )} />
                        <span className="text-sm text-dark-100 truncate font-mono">{pod.name}</span>
                      </div>
                      <span className={`badge ${getStatusStyle(pod.status)}`}>{pod.status}</span>
                      <span className="text-sm text-dark-300">{pod.ready}</span>
                      <span className={cn("text-sm", pod.restarts > 5 ? "text-danger font-semibold" : "text-dark-300")}>
                        {pod.restarts}
                      </span>
                      {!anyPanelOpen && (
                        <span className="text-xs text-dark-500 truncate">{pod.node || "—"}</span>
                      )}
                      <span className="text-xs text-dark-500">{pod.age}</span>
                    </div>
                  ))}
                </div>
              </div>
            )
          ) : activeTab === "deployments" ? (
            <ResourceTable
              cols={["Name", "Ready", "Status", "Replicas", "Age"]}
              rows={(deployments as Deployment[] || []).map((d) => [d.name, d.ready, d.status, String(d.replicas), d.age])}
              getStyle={getStatusStyle}
              onRowClick={(i) => {
                const dep = (deployments as Deployment[])?.[i];
                if (dep) setSelectedDeployment(selectedDeployment?.name === dep.name ? null : dep);
              }}
              selectedRowIndex={(deployments as Deployment[] || []).findIndex((d) => d.name === selectedDeployment?.name)}
            />
          ) : activeTab === "services" ? (
            <ResourceTable
              cols={["Name", "Type", "Cluster IP", "Ports", "Age"]}
              rows={(services as Service[] || []).map((s) => [s.name, s.type, s.cluster_ip || "—", s.ports, s.age])}
              onRowClick={(i) => {
                const svc = (services as Service[])?.[i];
                if (svc) setSelectedService(selectedService?.name === svc.name ? null : svc);
              }}
              selectedRowIndex={(services as Service[] || []).findIndex((s) => s.name === selectedService?.name)}
            />
          ) : activeTab === "statefulsets" ? (
            <ResourceTable
              cols={["Name", "Ready", "Status", "Replicas", "Age"]}
              rows={(statefulsets as { name: string; ready: string; status: string; replicas: number; age: string }[] || []).map((s) => [s.name, s.ready, s.status, String(s.replicas), s.age])}
              getStyle={getStatusStyle}
            />
          ) : activeTab === "daemonsets" ? (
            <ResourceTable
              cols={["Name", "Ready", "Status", "Desired", "Age"]}
              rows={(daemonsets as { name: string; ready: string; status: string; desired: number; age: string }[] || []).map((d) => [d.name, d.ready, d.status, String(d.desired), d.age])}
              getStyle={getStatusStyle}
            />
          ) : activeTab === "ingresses" ? (
            <ResourceTable
              cols={["Name", "Hosts", "Status", "Age"]}
              rows={(ingresses as Ingress[] || []).map((i) => [i.name, i.hosts, i.status, i.age])}
              getStyle={getStatusStyle}
              onRowClick={(i) => {
                const ing = (ingresses as Ingress[])?.[i];
                if (ing) setSelectedIngress(selectedIngress?.name === ing.name ? null : ing);
              }}
              selectedRowIndex={(ingresses as Ingress[] || []).findIndex((i) => i.name === selectedIngress?.name)}
            />
          ) : activeTab === "configmaps" ? (
            <ResourceTable
              cols={["Name", "Keys", "Age"]}
              rows={(configMaps ?? []).map((cm) => [cm.name, cm.data_keys.length ? cm.data_keys.slice(0, 3).join(", ") + (cm.data_keys.length > 3 ? ` +${cm.data_keys.length - 3}` : "") : "—", cm.age])}
              onRowClick={(i) => {
                const cm = (configMaps ?? [])[i];
                if (cm) setSelectedConfigMap(selectedConfigMap?.name === cm.name ? null : cm);
              }}
              selectedRowIndex={(configMaps ?? []).findIndex((cm) => cm.name === selectedConfigMap?.name)}
            />
          ) : (
            /* ── NODES TAB ── */
            <div className="space-y-5">
              {/* Cluster Resources section */}
              {clusterRes ? (
                <div className="rounded-xl bg-dark-800/40 border border-dark-700/30 p-4 space-y-4">
                  <div className="flex items-center justify-between mb-1">
                    <h3 className="text-[10px] uppercase tracking-wider text-dark-500 font-semibold">Cluster Resources</h3>
                    <div className="flex items-center gap-4 text-[11px] text-dark-500">
                      <span>
                        <span className={cn("font-semibold", nodesNotReady > 0 ? "text-danger" : "text-success")}>
                          {clusterRes.nodes_ready}
                        </span>
                        /{clusterRes.nodes_total} nodes ready
                      </span>
                      <span>
                        <span className="text-dark-300 font-semibold">{clusterRes.pods_running}</span>
                        /{clusterRes.pods_allocatable} pods
                      </span>
                    </div>
                  </div>

                  <AllocationBar
                    label="CPU"
                    icon={Cpu}
                    pct={clusterRes.cpu_request_pct}
                    requested={clusterRes.cpu_requested_display}
                    allocatable={clusterRes.cpu_allocatable_display}
                    used={clusterRes.cpu_used_display}
                  />
                  <AllocationBar
                    label="Memory"
                    icon={MemoryStick}
                    pct={clusterRes.memory_request_pct}
                    requested={clusterRes.memory_requested_display}
                    allocatable={clusterRes.memory_allocatable_display}
                    used={clusterRes.memory_used_display}
                  />

                  {(clusterRes.cpu_used_display || clusterRes.memory_used_display) && (
                    <p className="text-[10px] text-dark-600 pt-1">
                      * &quot;Used&quot; figures sourced from metrics-server
                    </p>
                  )}
                </div>
              ) : (
                <div className="rounded-xl bg-dark-800/40 border border-dark-700/30 p-4 flex items-center gap-2 text-dark-500 text-xs">
                  <Loader2 className="w-4 h-4 animate-spin" /> Loading cluster resources...
                </div>
              )}

              {/* Nodes table */}
              {!(nodes ?? []).length ? (
                <div className="empty-state !py-10">
                  <Cpu className="empty-icon" />
                  <p className="empty-text">No nodes found</p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <div className={cn(
                    "grid gap-2 text-[10px] uppercase tracking-wider text-dark-500 font-medium pb-3 border-b border-dark-700/40 mb-1 px-2",
                    anyPanelOpen
                      ? "grid-cols-[1fr_100px_70px_60px]"
                      : "grid-cols-[1fr_120px_80px_90px_100px_100px_60px]"
                  )}>
                    <span>Node</span>
                    <span>Role</span>
                    <span>Status</span>
                    {!anyPanelOpen && <><span>CPU alloc</span><span>Mem alloc</span><span>Version</span></>}
                    <span>Age</span>
                  </div>
                  <div className="space-y-0.5">
                    {(nodes ?? []).map((node) => (
                      <div
                        key={node.name}
                        onClick={() => setSelectedNode(selectedNode?.name === node.name ? null : node)}
                        className={cn(
                          "grid gap-2 items-center py-2.5 px-2 rounded-xl cursor-pointer transition-all",
                          anyPanelOpen
                            ? "grid-cols-[1fr_100px_70px_60px]"
                            : "grid-cols-[1fr_120px_80px_90px_100px_100px_60px]",
                          selectedNode?.name === node.name
                            ? "bg-primary-600/10 ring-1 ring-primary-500/20"
                            : node.status === "NotReady"
                            ? "bg-danger/[0.04] hover:bg-danger/[0.07]"
                            : "hover:bg-dark-800/50"
                        )}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <div className={cn(
                            "w-2 h-2 rounded-full flex-shrink-0",
                            node.status === "Ready" ? "bg-success" : "bg-danger animate-pulse"
                          )} />
                          <span className="text-sm font-mono text-dark-100 truncate">{node.name}</span>
                        </div>
                        <div className="flex gap-1 flex-wrap">
                          {node.roles.map((r) => (
                            <span
                              key={r}
                              className={cn(
                                "badge text-[10px]",
                                r === "control-plane" ? "badge-blue" : "badge-gray"
                              )}
                            >
                              {r}
                            </span>
                          ))}
                        </div>
                        <span className={`badge w-fit ${node.status === "Ready" ? "badge-green" : "badge-red"}`}>
                          {node.status}
                        </span>
                        {!anyPanelOpen && (
                          <>
                            <span className="text-sm text-dark-300 font-mono">{node.cpu_allocatable}</span>
                            <span className="text-sm text-dark-300 font-mono">{node.memory_allocatable}</span>
                            <span className="text-xs text-dark-400 truncate">{node.k8s_version}</span>
                          </>
                        )}
                        <span className="text-xs text-dark-500">{node.age}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* ── Right-side pod detail panel ── */}
        {selectedPod && (
          <div className="w-[440px] flex-shrink-0 sticky top-4" style={{ maxHeight: "calc(100vh - 8rem)" }}>
            <PodDetailPanel
              pod={selectedPod}
              cluster={selectedContext}
              namespace={selectedNamespace}
              onClose={() => setSelectedPod(null)}
              onRaiseIncident={openIncidentModal}
              onShell={() => setShellPod(selectedPod)}
              onEdit={() => setYamlEditor({ resourceType: "pod", resourceName: selectedPod.name })}
              onDelete={() => setDeleteConfirm({ open: true, pod: selectedPod })}
            />
          </div>
        )}

        {/* ── Right-side node detail panel ── */}
        {selectedNode && (
          <div className="w-[440px] flex-shrink-0 sticky top-4" style={{ maxHeight: "calc(100vh - 8rem)" }}>
            <NodeDetailPanel
              node={selectedNode}
              cluster={selectedContext}
              onClose={() => setSelectedNode(null)}
            />
          </div>
        )}

        {/* ── Right-side deployment detail panel ── */}
        {selectedDeployment && (
          <div className="w-[440px] flex-shrink-0 sticky top-4" style={{ maxHeight: "calc(100vh - 8rem)" }}>
            <DeploymentDetailPanel
              dep={selectedDeployment}
              cluster={selectedContext}
              namespace={selectedNamespace}
              onClose={() => setSelectedDeployment(null)}
              onEdit={() => setYamlEditor({ resourceType: "deployment", resourceName: selectedDeployment.name })}
            />
          </div>
        )}

        {/* ── Right-side service detail panel ── */}
        {selectedService && (
          <div className="w-[440px] flex-shrink-0 sticky top-4" style={{ maxHeight: "calc(100vh - 8rem)" }}>
            <ServiceDetailPanel
              svc={selectedService}
              cluster={selectedContext}
              namespace={selectedNamespace}
              onClose={() => setSelectedService(null)}
              onEdit={() => setYamlEditor({ resourceType: "service", resourceName: selectedService.name })}
            />
          </div>
        )}

        {/* ── Right-side ingress detail panel ── */}
        {selectedIngress && (
          <div className="w-[440px] flex-shrink-0 sticky top-4" style={{ maxHeight: "calc(100vh - 8rem)" }}>
            <IngressDetailPanel
              ing={selectedIngress}
              cluster={selectedContext}
              namespace={selectedNamespace}
              onClose={() => setSelectedIngress(null)}
              onEdit={() => setYamlEditor({ resourceType: "ingress", resourceName: selectedIngress.name })}
            />
          </div>
        )}

        {/* ── Right-side configmap detail panel ── */}
        {selectedConfigMap && (
          <div className="w-[440px] flex-shrink-0 sticky top-4" style={{ maxHeight: "calc(100vh - 8rem)" }}>
            <ConfigMapDetailPanel
              cm={selectedConfigMap}
              cluster={selectedContext}
              namespace={selectedNamespace}
              onClose={() => setSelectedConfigMap(null)}
              onEdit={() => setYamlEditor({ resourceType: "configmap", resourceName: selectedConfigMap.name })}
            />
          </div>
        )}
      </div>

      {/* ── Pod delete confirmation ── */}
      <ConfirmDialog
        open={deleteConfirm.open}
        title="Delete Pod"
        message={`Delete "${deleteConfirm.pod?.name}"? A new pod will be scheduled by the controller.`}
        confirmLabel="Delete"
        destructive
        loading={deletePodMutation.isPending}
        onConfirm={() => deleteConfirm.pod && deletePodMutation.mutate(deleteConfirm.pod)}
        onCancel={() => setDeleteConfirm({ open: false, pod: null })}
      />

      {/* ── YAML editor modal ── */}
      {yamlEditor && (
        <YamlEditorModal
          resourceType={yamlEditor.resourceType}
          resourceName={yamlEditor.resourceName}
          cluster={selectedContext}
          namespace={selectedNamespace}
          onClose={() => setYamlEditor(null)}
          onSaved={() => {
            queryClient.invalidateQueries({ queryKey: ["k8sPods", selectedContext, selectedNamespace] });
            queryClient.invalidateQueries({ queryKey: ["k8sDeployments", selectedContext, selectedNamespace] });
            queryClient.invalidateQueries({ queryKey: ["k8sServices", selectedContext, selectedNamespace] });
            queryClient.invalidateQueries({ queryKey: ["k8sIngress", selectedContext, selectedNamespace] });
            queryClient.invalidateQueries({ queryKey: ["k8sCMs", selectedContext, selectedNamespace] });
            setYamlEditor(null);
          }}
        />
      )}

      </div>{/* end pb-80 wrapper */}

      {/* ── Pod shell drawer (outside wrapper so it's always fixed-positioned) ── */}
      {shellPod && (
        <PodShellPanel
          pod={shellPod}
          cluster={selectedContext}
          namespace={selectedNamespace}
          onClose={() => setShellPod(null)}
        />
      )}

      {/* ── Quick create incident modal ── */}
      {showIncidentModal && (
        <div className="modal-overlay" onClick={() => setShowIncidentModal(false)}>
          <div className="card w-full max-w-lg" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-4">
              <h2 className="section-title">Raise Incident</h2>
              <button onClick={() => setShowIncidentModal(false)} className="text-dark-400 hover:text-dark-100">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="space-y-4">
              <div>
                <label className="block text-[10px] uppercase tracking-wider text-dark-500 font-medium mb-1.5">
                  Title
                </label>
                <input
                  className="input w-full"
                  value={incidentTitle}
                  onChange={(e) => setIncidentTitle(e.target.value)}
                />
              </div>
              <div>
                <label className="block text-[10px] uppercase tracking-wider text-dark-500 font-medium mb-1.5">
                  Description
                </label>
                <textarea
                  className="input w-full font-mono text-sm"
                  rows={6}
                  value={incidentDesc}
                  onChange={(e) => setIncidentDesc(e.target.value)}
                />
              </div>
              <div>
                <label className="block text-[10px] uppercase tracking-wider text-dark-500 font-medium mb-1.5">
                  Severity
                </label>
                <div className="flex gap-2">
                  {(["critical", "high", "medium", "low"] as const).map((s) => {
                    const styles: Record<string, string> = {
                      critical: "bg-danger/20 border-danger/50 text-danger",
                      high: "bg-corange/20 border-corange/50 text-corange",
                      medium: "bg-warning/20 border-warning/50 text-warning",
                      low: "bg-success/20 border-success/50 text-success",
                    };
                    return (
                      <button
                        key={s}
                        onClick={() => setIncidentSev(s)}
                        className={cn(
                          "flex-1 py-1.5 rounded-lg text-xs font-semibold border capitalize transition-all",
                          incidentSev === s
                            ? styles[s]
                            : "border-dark-700/40 text-dark-500 hover:border-dark-600"
                        )}
                      >
                        {s}
                      </button>
                    );
                  })}
                </div>
              </div>
              <div className="flex gap-2 justify-end pt-1">
                <button onClick={() => setShowIncidentModal(false)} className="btn-secondary text-sm !py-2 !px-4">
                  Cancel
                </button>
                <button
                  onClick={() =>
                    createIncidentMutation.mutate({
                      title: incidentTitle,
                      description: incidentDesc,
                      severity: incidentSev,
                    })
                  }
                  disabled={!incidentTitle || createIncidentMutation.isPending}
                  className="btn-primary text-sm !py-2 !px-4 flex items-center gap-2"
                >
                  {createIncidentMutation.isPending && <Loader2 className="w-4 h-4 animate-spin" />}
                  Create Incident
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </PageLayout>
  );
}
