"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { k8sApi } from "@/lib/api";
import { useAuthStore } from "@/stores/auth";
import Sidebar from "@/components/Sidebar";
import { Box, Server, AlertTriangle, CheckCircle, RefreshCw, FileText, Loader2, Scan, X } from "lucide-react";
import toast from "react-hot-toast";

export default function KubernetesPage() {
  const router = useRouter();
  const { fetchUser, user } = useAuthStore();
  const queryClient = useQueryClient();
  const [selectedCluster, setSelectedCluster] = useState("");
  const [selectedNamespace, setSelectedNamespace] = useState("default");
  const [selectedPod, setSelectedPod] = useState<any>(null);
  const [showLogs, setShowLogs] = useState(false);

  useEffect(() => {
    if (!localStorage.getItem("token")) { router.push("/login"); return; }
    fetchUser();
  }, [fetchUser, router]);

  const { data: clusterData, isLoading: loadingClusters } = useQuery({
    queryKey: ["k8sClusters"], queryFn: () => k8sApi.getClusters().then((r) => r.data), enabled: !!user,
  });

  useEffect(() => {
    if (clusterData?.clusters?.length && !selectedCluster) {
      const cur = clusterData.clusters.find((c: any) => c.is_current);
      setSelectedCluster(cur?.name || clusterData.clusters[0].name);
    }
  }, [clusterData, selectedCluster]);

  const { data: namespaces } = useQuery({
    queryKey: ["k8sNamespaces", selectedCluster], queryFn: () => k8sApi.getNamespaces(selectedCluster).then((r) => r.data), enabled: !!selectedCluster,
  });

  const { data: podData, isLoading: loadingPods, refetch: refetchPods } = useQuery({
    queryKey: ["k8sPods", selectedCluster, selectedNamespace],
    queryFn: () => k8sApi.getPods(selectedCluster, selectedNamespace).then((r) => r.data),
    enabled: !!selectedCluster && !!selectedNamespace, refetchInterval: 30000,
  });

  const { data: logData, isLoading: loadingLogs } = useQuery({
    queryKey: ["k8sLogs", selectedPod?.name, selectedCluster, selectedNamespace],
    queryFn: () => k8sApi.getPodLogs(selectedPod.name, selectedCluster, selectedNamespace).then((r) => r.data),
    enabled: !!selectedPod && showLogs,
  });

  const scanMutation = useMutation({
    mutationFn: () => k8sApi.scan(selectedCluster, selectedNamespace),
    onSuccess: (res) => {
      const d = res.data;
      if (d.incidents_created > 0) { toast.success(`Created ${d.incidents_created} incident(s)`); queryClient.invalidateQueries({ queryKey: ["incidents"] }); }
      else if (d.failing_pods.length > 0) toast.success("Incidents already exist for failing pods");
      else toast.success("All pods healthy!");
    },
    onError: () => toast.error("Scan failed"),
  });

  const getStatusStyle = (status: string) => {
    if (["Running", "Succeeded"].some((s) => status.includes(s))) return "badge-green";
    if (["CrashLoopBackOff", "OOMKilled", "Error", "Failed"].some((s) => status.includes(s))) return "badge-red";
    if (["Pending", "NotReady"].some((s) => status.includes(s))) return "badge-yellow";
    if (["ImagePullBackOff"].some((s) => status.includes(s))) return "badge-orange";
    return "badge-gray";
  };

  return (
    <div className="flex">
      <Sidebar />
      <main className="ml-64 flex-1 p-8 min-h-screen">
        <div className="page-header flex items-center justify-between">
          <div>
            <h1 className="page-title">Kubernetes</h1>
            <p className="page-subtitle">Monitor clusters, namespaces, and pod health</p>
          </div>
          <div className="flex gap-2">
            <button onClick={() => refetchPods()} className="btn-secondary flex items-center gap-2 text-sm"><RefreshCw className="w-4 h-4" /> Refresh</button>
            <button onClick={() => scanMutation.mutate()} disabled={scanMutation.isPending} className="btn-primary flex items-center gap-2 text-sm">
              {scanMutation.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Scan className="w-4 h-4" />}
              {scanMutation.isPending ? "Scanning..." : "Scan & Create Incidents"}
            </button>
          </div>
        </div>

        <div className="flex gap-4 mb-6">
          <div className="w-80">
            <label className="block text-[10px] uppercase tracking-wider text-dark-500 font-medium mb-1.5">Cluster</label>
            <select className="input" value={selectedCluster} onChange={(e) => { setSelectedCluster(e.target.value); setSelectedNamespace("default"); setSelectedPod(null); }}>
              {loadingClusters && <option>Loading...</option>}
              {!clusterData?.clusters?.length && <option value="">No clusters found</option>}
              {clusterData?.clusters?.map((c: any) => (
                <option key={c.name} value={c.name}>{c.name} {c.is_current ? "(current)" : ""}</option>
              ))}
            </select>
          </div>
          <div className="w-52">
            <label className="block text-[10px] uppercase tracking-wider text-dark-500 font-medium mb-1.5">Namespace</label>
            <select className="input" value={selectedNamespace} onChange={(e) => { setSelectedNamespace(e.target.value); setSelectedPod(null); }}>
              {namespaces?.map((ns: any) => <option key={ns.name} value={ns.name}>{ns.name}</option>)}
            </select>
          </div>
        </div>

        {podData && (
          <div className="flex gap-4 mb-6">
            <div className="stat-card"><div className="stat-icon bg-blue-500/10 border border-blue-500/20"><Box className="w-5 h-5 text-blue-400" /></div><div><p className="text-[10px] uppercase tracking-wider text-dark-500 font-medium">Total</p><p className="text-xl font-bold text-dark-100">{podData.total}</p></div></div>
            <div className="stat-card"><div className="stat-icon bg-emerald-500/10 border border-emerald-500/20"><CheckCircle className="w-5 h-5 text-emerald-400" /></div><div><p className="text-[10px] uppercase tracking-wider text-dark-500 font-medium">Healthy</p><p className="text-xl font-bold text-emerald-400">{podData.healthy}</p></div></div>
            <div className="stat-card"><div className="stat-icon bg-red-500/10 border border-red-500/20"><AlertTriangle className="w-5 h-5 text-red-400" /></div><div><p className="text-[10px] uppercase tracking-wider text-dark-500 font-medium">Unhealthy</p><p className="text-xl font-bold text-red-400">{podData.unhealthy}</p></div></div>
          </div>
        )}

        <div className="card">
          <h2 className="section-title mb-4"><Server className="w-5 h-5 text-primary-400" /> Pods</h2>
          {loadingPods ? (
            <div className="flex items-center gap-2 text-dark-400 py-12 justify-center text-sm"><Loader2 className="w-5 h-5 animate-spin" /> Loading pods...</div>
          ) : !podData?.pods?.length ? (
            <div className="empty-state"><Box className="empty-icon" /><p className="empty-text">No pods in this namespace</p>{!selectedCluster && <p className="empty-hint">Configure ~/.kube/config to connect</p>}</div>
          ) : (
            <div className="overflow-x-auto">
              <div className="grid grid-cols-[1fr_110px_70px_70px_110px_60px_50px] gap-2 text-[10px] uppercase tracking-wider text-dark-500 font-medium pb-3 border-b border-dark-700/40 mb-1 px-2">
                <span>Pod</span><span>Status</span><span>Ready</span><span>Restarts</span><span>Node</span><span>Age</span><span></span>
              </div>
              <div className="space-y-0.5">
                {podData.pods.map((pod: any) => (
                  <div key={pod.name} onClick={() => { setSelectedPod(pod); setShowLogs(false); }}
                    className={`grid grid-cols-[1fr_110px_70px_70px_110px_60px_50px] gap-2 items-center py-2.5 px-2 rounded-xl cursor-pointer transition-all duration-150 ${
                      selectedPod?.name === pod.name ? "bg-primary-600/10 ring-1 ring-primary-500/20" : "hover:bg-dark-800/50"
                    } ${!pod.is_healthy ? "bg-red-500/[0.03]" : ""}`}>
                    <div className="flex items-center gap-2 min-w-0">
                      <div className={`w-2 h-2 rounded-full flex-shrink-0 ${pod.is_healthy ? "bg-emerald-400" : "bg-red-400 animate-pulse"}`} />
                      <span className="text-sm text-dark-100 truncate font-mono">{pod.name}</span>
                    </div>
                    <span className={`badge ${getStatusStyle(pod.status)}`}>{pod.status}</span>
                    <span className="text-sm text-dark-300">{pod.ready}</span>
                    <span className={`text-sm ${pod.restarts > 5 ? "text-red-400 font-medium" : "text-dark-300"}`}>{pod.restarts}</span>
                    <span className="text-xs text-dark-500 truncate">{pod.node || "—"}</span>
                    <span className="text-xs text-dark-500">{pod.age}</span>
                    <button onClick={(e) => { e.stopPropagation(); setSelectedPod(pod); setShowLogs(true); }} className="text-dark-500 hover:text-primary-400 transition-colors">
                      <FileText className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {selectedPod && !showLogs && (
          <div className="card mt-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="section-title">Pod Details — <span className="font-mono text-primary-400">{selectedPod.name}</span></h2>
              <button onClick={() => setSelectedPod(null)} className="text-dark-400 hover:text-dark-100 p-1"><X className="w-5 h-5" /></button>
            </div>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-5">
              <div><p className="text-[10px] uppercase tracking-wider text-dark-500 font-medium">Status</p><p className={`text-sm font-medium mt-1 ${getStatusStyle(selectedPod.status).replace("badge-", "text-").replace("green", "emerald-400").replace("red", "red-400").replace("yellow", "amber-400")}`}>{selectedPod.status}</p></div>
              <div><p className="text-[10px] uppercase tracking-wider text-dark-500 font-medium">Ready</p><p className="text-sm text-dark-100 mt-1">{selectedPod.ready}</p></div>
              <div><p className="text-[10px] uppercase tracking-wider text-dark-500 font-medium">Restarts</p><p className="text-sm text-dark-100 mt-1">{selectedPod.restarts}</p></div>
              <div><p className="text-[10px] uppercase tracking-wider text-dark-500 font-medium">IP</p><p className="text-sm text-dark-100 font-mono mt-1">{selectedPod.ip || "—"}</p></div>
            </div>
            <p className="text-[10px] uppercase tracking-wider text-dark-500 font-medium mb-2">Containers</p>
            <div className="space-y-1.5">
              {selectedPod.containers?.map((c: any) => (
                <div key={c.name} className="bg-dark-900/50 border border-dark-700/30 rounded-xl p-3 flex items-center justify-between">
                  <div>
                    <p className="text-sm text-dark-100 font-mono">{c.name}</p>
                    <p className="text-xs text-dark-400 mt-0.5">State: {c.state} · Restarts: {c.restart_count}{c.reason ? ` · ${c.reason}` : ""}</p>
                    {c.message && <p className="text-xs text-red-400/80 mt-0.5">{c.message}</p>}
                  </div>
                  <div className={`w-2.5 h-2.5 rounded-full ${c.ready ? "bg-emerald-400" : "bg-red-400"}`} />
                </div>
              ))}
            </div>
            <button onClick={() => setShowLogs(true)} className="btn-secondary mt-4 flex items-center gap-2 text-sm"><FileText className="w-4 h-4" /> View Logs</button>
          </div>
        )}

        {showLogs && selectedPod && (
          <div className="card mt-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="section-title">Logs — <span className="font-mono text-primary-400">{selectedPod.name}</span></h2>
              <button onClick={() => setShowLogs(false)} className="text-dark-400 hover:text-dark-100 p-1"><X className="w-5 h-5" /></button>
            </div>
            {loadingLogs ? (
              <div className="flex items-center gap-2 text-dark-400 py-12 justify-center text-sm"><Loader2 className="w-5 h-5 animate-spin" /> Fetching logs...</div>
            ) : (
              <pre className="bg-dark-950/80 border border-dark-700/30 rounded-xl p-4 text-xs text-dark-300 font-mono whitespace-pre-wrap max-h-[500px] overflow-y-auto leading-relaxed">
                {logData?.logs || "No logs available."}
              </pre>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
