"use client";


import { useEffect, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { k8sApi } from "@/lib/api";
import { useRequireFeature } from "@/hooks/useRequireFeature";
import { PageLayout } from "@/components/PageLayout";
import { TableRowsSkeleton } from "@/components/LoadingSkeleton";
import {
  Box,
  Server,
  AlertTriangle,
  CheckCircle,
  RefreshCw,
  FileText,
  Loader2,
  Scan,
  X,
  Layers,
  Network,
  Route,
} from "lucide-react";
import toast from "react-hot-toast";

type TabId = "pods" | "deployments" | "services" | "statefulsets" | "daemonsets" | "ingresses";

const TABS: { id: TabId; label: string; icon: typeof Box }[] = [
  { id: "pods", label: "Pods", icon: Box },
  { id: "deployments", label: "Deployments", icon: Layers },
  { id: "services", label: "Services", icon: Network },
  { id: "statefulsets", label: "StatefulSets", icon: Server },
  { id: "daemonsets", label: "DaemonSets", icon: Server },
  { id: "ingresses", label: "Ingress", icon: Route },
];

export default function KubernetesPage() {
  const user = useRequireFeature("kubernetes");
  const queryClient = useQueryClient();
  const [selectedContext, setSelectedContext] = useState("");
  const [selectedNamespace, setSelectedNamespace] = useState("default");
  const [activeTab, setActiveTab] = useState<TabId>("pods");
  const [selectedPod, setSelectedPod] = useState<{
    name: string;
    status: string;
    ready: string;
    restarts: number;
    ip?: string;
    containers?: { name: string; state: string; restart_count: number; reason?: string; message?: string; ready: boolean }[];
  } | null>(null);
  const [showLogs, setShowLogs] = useState(false);


  const { data: clusterData, isLoading: loadingClusters } = useQuery({
    queryKey: ["k8sClusters"],
    queryFn: () => k8sApi.getClusters().then((r) => r.data),
    enabled: !!user,
  });

  useEffect(() => {
    if (clusterData?.clusters?.length && !selectedContext) {
      const cur = clusterData.clusters.find((c: { is_current: boolean }) => c.is_current);
      setSelectedContext(cur?.context || clusterData.clusters[0].context);
    }
  }, [clusterData, selectedContext]);

  const selectedClusterDisplay =
    clusterData?.clusters?.find((c: { context: string }) => c.context === selectedContext)?.name ||
    selectedContext;

  const { data: namespaces } = useQuery({
    queryKey: ["k8sNamespaces", selectedContext],
    queryFn: () => k8sApi.getNamespaces(selectedContext).then((r) => r.data),
    enabled: !!selectedContext,
  });

  const { data: overview, refetch: refetchOverview } = useQuery({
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

  const { data: logData, isLoading: loadingLogs } = useQuery({
    queryKey: ["k8sLogs", selectedPod?.name, selectedContext, selectedNamespace],
    queryFn: () => k8sApi.getPodLogs(selectedPod!.name, selectedContext, selectedNamespace).then((r) => r.data),
    enabled: !!selectedPod && showLogs,
  });

  const scanMutation = useMutation({
    mutationFn: () => k8sApi.scan(selectedContext, selectedNamespace),
    onSuccess: (res) => {
      const d = res.data;
      if (d.incidents_created > 0) {
        toast.success(`Created ${d.incidents_created} incident(s)`);
        queryClient.invalidateQueries({ queryKey: ["incidents"] });
      } else if (d.failing_pods?.length > 0) toast.success("Incidents already exist for failing pods");
      else toast.success("All pods healthy!");
    },
    onError: () => toast.error("Scan failed"),
  });

  const refreshAll = () => {
    refetchOverview();
    refetchPods();
    queryClient.invalidateQueries({ queryKey: ["k8sDeployments"] });
    queryClient.invalidateQueries({ queryKey: ["k8sServices"] });
  };

  const getStatusStyle = (status: string) => {
    if (["Running", "Succeeded", "Available", "Ready", "Active"].some((s) => status.includes(s)))
      return "badge-green";
    if (["CrashLoopBackOff", "OOMKilled", "Error", "Failed", "NotReady"].some((s) => status.includes(s)))
      return "badge-red";
    if (["Pending", "Progressing"].some((s) => status.includes(s))) return "badge-yellow";
    if (["ImagePullBackOff"].some((s) => status.includes(s))) return "badge-orange";
    return "badge-gray";
  };

  const tabLoading =
    (activeTab === "pods" && loadingPods) ||
    (activeTab === "deployments" && loadingDeployments) ||
    (activeTab === "services" && loadingServices) ||
    (activeTab === "statefulsets" && loadingSts) ||
    (activeTab === "daemonsets" && loadingDs) ||
    (activeTab === "ingresses" && loadingIngress);

  return (
    <PageLayout>
        <div className="page-header flex items-center justify-between">
          <div>
            <h1 className="page-title">Kubernetes</h1>
            <p className="page-subtitle">
              Cluster <span className="text-primary-400 font-medium">{selectedClusterDisplay || "—"}</span>
              {overview ? ` · namespace ${overview.namespace}` : ""}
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

        <div className="flex flex-wrap gap-4 mb-6">
          <div className="min-w-[220px] flex-1 max-w-sm">
            <label className="block text-[10px] uppercase tracking-wider text-dark-500 font-medium mb-1.5">Cluster</label>
            <select
              className="input"
              value={selectedContext}
              onChange={(e) => {
                setSelectedContext(e.target.value);
                setSelectedNamespace("default");
                setSelectedPod(null);
              }}
            >
              {loadingClusters && <option>Loading...</option>}
              {!clusterData?.clusters?.length && <option value="">No clusters found</option>}
              {clusterData?.clusters?.map((c: { context: string; name: string; is_current: boolean }) => (
                <option key={c.context} value={c.context}>
                  {c.name}
                  {c.is_current ? " (current)" : ""}
                </option>
              ))}
            </select>
          </div>
          <div className="w-52">
            <label className="block text-[10px] uppercase tracking-wider text-dark-500 font-medium mb-1.5">Namespace</label>
            <select
              className="input"
              value={selectedNamespace}
              onChange={(e) => {
                setSelectedNamespace(e.target.value);
                setSelectedPod(null);
              }}
            >
              {namespaces?.map((ns: { name: string }) => (
                <option key={ns.name} value={ns.name}>
                  {ns.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        {overview && (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 mb-6">
            {[
              { label: "Pods", value: overview.pods_total, sub: `${overview.pods_unhealthy} unhealthy`, color: "text-info" },
              { label: "Deployments", value: overview.deployments, color: "text-primary-400" },
              { label: "Services", value: overview.services, color: "text-cpurple" },
              { label: "StatefulSets", value: overview.statefulsets, color: "text-ccyan" },
              { label: "DaemonSets", value: overview.daemonsets, color: "text-warning" },
              { label: "Ingress", value: overview.ingresses, color: "text-corange" },
            ].map((s) => (
              <div key={s.label} className="rounded-xl bg-dark-900/50 border border-dark-700/30 p-3">
                <p className="text-[10px] uppercase tracking-wider text-dark-500">{s.label}</p>
                <p className={`text-xl font-bold mt-0.5 ${s.color}`}>{s.value}</p>
                {s.sub && <p className="text-[10px] text-danger/80 mt-0.5">{s.sub}</p>}
              </div>
            ))}
          </div>
        )}

        <div className="flex flex-wrap gap-1 mb-4 p-1 bg-dark-900/50 border border-dark-700/30 rounded-xl w-fit">
          {TABS.map((tab) => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm font-medium transition-all ${
                  activeTab === tab.id
                    ? "bg-primary-600/20 text-primary-400"
                    : "text-dark-400 hover:text-dark-200 hover:bg-dark-800/50"
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="card">
          {tabLoading ? (
            <TableRowsSkeleton rows={6} />
          ) : activeTab === "pods" ? (
            !podData?.pods?.length ? (
              <div className="empty-state">
                <Box className="empty-icon" />
                <p className="empty-text">No pods in this namespace</p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <div className="grid grid-cols-[1fr_110px_70px_70px_110px_60px_50px] gap-2 text-[10px] uppercase tracking-wider text-dark-500 font-medium pb-3 border-b border-dark-700/40 mb-1 px-2">
                  <span>Pod</span>
                  <span>Status</span>
                  <span>Ready</span>
                  <span>Restarts</span>
                  <span>Node</span>
                  <span>Age</span>
                  <span />
                </div>
                <div className="space-y-0.5">
                  {podData.pods.map((pod: {
                    name: string;
                    status: string;
                    ready: string;
                    restarts: number;
                    node?: string;
                    age: string;
                    is_healthy: boolean;
                  }) => (
                    <div
                      key={pod.name}
                      onClick={() => {
                        setSelectedPod(pod);
                        setShowLogs(false);
                      }}
                      className={`grid grid-cols-[1fr_110px_70px_70px_110px_60px_50px] gap-2 items-center py-2.5 px-2 rounded-xl cursor-pointer transition-all ${
                        selectedPod?.name === pod.name ? "bg-primary-600/10 ring-1 ring-primary-500/20" : "hover:bg-dark-800/50"
                      } ${!pod.is_healthy ? "bg-danger/[0.03]" : ""}`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <div className={`w-2 h-2 rounded-full flex-shrink-0 ${pod.is_healthy ? "bg-success" : "bg-danger animate-pulse"}`} />
                        <span className="text-sm text-dark-100 truncate font-mono">{pod.name}</span>
                      </div>
                      <span className={`badge ${getStatusStyle(pod.status)}`}>{pod.status}</span>
                      <span className="text-sm text-dark-300">{pod.ready}</span>
                      <span className={`text-sm ${pod.restarts > 5 ? "text-danger font-medium" : "text-dark-300"}`}>{pod.restarts}</span>
                      <span className="text-xs text-dark-500 truncate">{pod.node || "—"}</span>
                      <span className="text-xs text-dark-500">{pod.age}</span>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedPod(pod);
                          setShowLogs(true);
                        }}
                        className="text-dark-500 hover:text-primary-400"
                      >
                        <FileText className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )
          ) : activeTab === "deployments" ? (
            <ResourceTable
              cols={["Name", "Ready", "Status", "Replicas", "Age"]}
              rows={(deployments || []).map((d: { name: string; ready: string; status: string; replicas: number; age: string }) => [
                d.name,
                d.ready,
                d.status,
                String(d.replicas),
                d.age,
              ])}
              getStatusStyle={getStatusStyle}
            />
          ) : activeTab === "services" ? (
            <ResourceTable
              cols={["Name", "Type", "Cluster IP", "Ports", "Age"]}
              rows={(services || []).map((s: { name: string; type: string; cluster_ip?: string; ports: string; age: string }) => [
                s.name,
                s.type,
                s.cluster_ip || "—",
                s.ports,
                s.age,
              ])}
            />
          ) : activeTab === "statefulsets" ? (
            <ResourceTable
              cols={["Name", "Ready", "Status", "Replicas", "Age"]}
              rows={(statefulsets || []).map((s: { name: string; ready: string; status: string; replicas: number; age: string }) => [
                s.name,
                s.ready,
                s.status,
                String(s.replicas),
                s.age,
              ])}
              getStatusStyle={getStatusStyle}
            />
          ) : activeTab === "daemonsets" ? (
            <ResourceTable
              cols={["Name", "Ready", "Status", "Desired", "Age"]}
              rows={(daemonsets || []).map((d: { name: string; ready: string; status: string; desired: number; age: string }) => [
                d.name,
                d.ready,
                d.status,
                String(d.desired),
                d.age,
              ])}
              getStatusStyle={getStatusStyle}
            />
          ) : (
            <ResourceTable
              cols={["Name", "Hosts", "Status", "Age"]}
              rows={(ingresses || []).map((i: { name: string; hosts: string; status: string; age: string }) => [
                i.name,
                i.hosts,
                i.status,
                i.age,
              ])}
              getStatusStyle={getStatusStyle}
            />
          )}
        </div>

        {selectedPod && !showLogs && (
          <div className="card mt-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="section-title">
                Pod — <span className="font-mono text-primary-400">{selectedPod.name}</span>
              </h2>
              <button onClick={() => setSelectedPod(null)} className="text-dark-400 hover:text-dark-100">
                <X className="w-5 h-5" />
              </button>
            </div>
            <button onClick={() => setShowLogs(true)} className="btn-secondary text-sm flex items-center gap-2">
              <FileText className="w-4 h-4" /> View Logs
            </button>
          </div>
        )}

        {showLogs && selectedPod && (
          <div className="card mt-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="section-title">
                Logs — <span className="font-mono text-primary-400">{selectedPod.name}</span>
              </h2>
              <button onClick={() => setShowLogs(false)} className="text-dark-400 hover:text-dark-100">
                <X className="w-5 h-5" />
              </button>
            </div>
            {loadingLogs ? (
              <div className="flex items-center gap-2 text-dark-400 py-12 justify-center text-sm">
                <Loader2 className="w-5 h-5 animate-spin" /> Fetching logs...
              </div>
            ) : (
              <pre className="bg-dark-950/80 border border-dark-700/30 rounded-xl p-4 text-xs text-dark-300 font-mono whitespace-pre-wrap max-h-[500px] overflow-y-auto">
                {logData?.logs || "No logs available."}
              </pre>
            )}
          </div>
        )}
    </PageLayout>
  );
}

function ResourceTable({
  cols,
  rows,
  getStatusStyle,
}: {
  cols: string[];
  rows: string[][];
  getStatusStyle?: (s: string) => string;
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
        {cols.map((c) => (
          <span key={c}>{c}</span>
        ))}
      </div>
      <div className="space-y-0.5">
        {rows.map((row, i) => (
          <div
            key={i}
            className="gap-2 items-center py-2.5 px-2 rounded-xl hover:bg-dark-800/40"
            style={{ display: "grid", gridTemplateColumns: gridCols }}
          >
            {row.map((cell, j) =>
              j === 2 && getStatusStyle && cols[2] === "Status" ? (
                <span key={j} className={`badge ${getStatusStyle(cell)} w-fit`}>
                  {cell}
                </span>
              ) : (
                <span key={j} className={`text-sm truncate ${j === 0 ? "font-mono text-dark-100" : "text-dark-300"}`}>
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
