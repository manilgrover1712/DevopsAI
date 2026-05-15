"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { incidentsApi } from "@/lib/api";
import { useAuthStore } from "@/stores/auth";
import Sidebar from "@/components/Sidebar";
import ReactMarkdown from "react-markdown";
import { Plus, AlertTriangle, Sparkles, X, Loader2 } from "lucide-react";
import toast from "react-hot-toast";

export default function IncidentsPage() {
  const router = useRouter();
  const { fetchUser, user } = useAuthStore();
  const queryClient = useQueryClient();
  const [showCreate, setShowCreate] = useState(false);
  const [selectedIncident, setSelectedIncident] = useState<any>(null);
  const [form, setForm] = useState({ title: "", description: "", severity: "medium" });
  const [limit, setLimit] = useState(50);

  useEffect(() => {
    if (!localStorage.getItem("token")) { router.push("/login"); return; }
    fetchUser();
  }, [fetchUser, router]);

  const { data: incidents, isLoading } = useQuery({
    queryKey: ["incidents", limit],
    queryFn: () => incidentsApi.list({ limit }).then((r) => r.data),
    enabled: !!user,
  });

  const createMutation = useMutation({
    mutationFn: () => incidentsApi.create(form),
    onSuccess: () => { toast.success("Incident created"); setShowCreate(false); setForm({ title: "", description: "", severity: "medium" }); queryClient.invalidateQueries({ queryKey: ["incidents"] }); },
    onError: () => toast.error("Failed to create incident"),
  });

  const rcaMutation = useMutation({
    mutationFn: (id: number) => incidentsApi.generateRca(id),
    onSuccess: (res) => { setSelectedIncident(res.data); queryClient.invalidateQueries({ queryKey: ["incidents"] }); toast.success("RCA generated"); },
    onError: () => toast.error("RCA generation failed"),
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, data }: { id: number; data: Record<string, unknown> }) => incidentsApi.update(id, data),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["incidents"] }); toast.success("Updated"); },
  });

  const sev: Record<string, string> = { critical: "badge-red", high: "badge-orange", medium: "badge-yellow", low: "badge-green" };
  const stat: Record<string, string> = { open: "badge-red", investigating: "badge-yellow", identified: "badge-blue", monitoring: "badge-purple", resolved: "badge-green" };

  return (
    <div className="flex">
      <Sidebar />
      <main className="ml-64 flex-1 p-8 min-h-screen">
        <div className="page-header flex items-center justify-between">
          <div>
            <h1 className="page-title">Incidents</h1>
            <p className="page-subtitle">Track and manage incidents with AI-powered RCA</p>
          </div>
          <button onClick={() => setShowCreate(true)} className="btn-primary flex items-center gap-2 text-sm">
            <Plus className="w-4 h-4" /> New Incident
          </button>
        </div>

        {showCreate && (
          <div className="modal-overlay" onClick={() => setShowCreate(false)}>
            <div className="card w-full max-w-lg" onClick={(e) => e.stopPropagation()}>
              <div className="flex items-center justify-between mb-6">
                <h2 className="section-title">Create Incident</h2>
                <button onClick={() => setShowCreate(false)} className="text-dark-400 hover:text-dark-100 transition-colors p-1"><X className="w-5 h-5" /></button>
              </div>
              <div className="space-y-4">
                <div>
                  <label className="block text-xs font-medium text-dark-300 mb-1.5 uppercase tracking-wide">Title</label>
                  <input className="input" placeholder="Incident title" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
                </div>
                <div>
                  <label className="block text-xs font-medium text-dark-300 mb-1.5 uppercase tracking-wide">Description</label>
                  <textarea className="input h-24 resize-none" placeholder="Describe the incident..." value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
                </div>
                <div>
                  <label className="block text-xs font-medium text-dark-300 mb-1.5 uppercase tracking-wide">Severity</label>
                  <select className="input" value={form.severity} onChange={(e) => setForm({ ...form, severity: e.target.value })}>
                    <option value="critical">Critical</option><option value="high">High</option><option value="medium">Medium</option><option value="low">Low</option>
                  </select>
                </div>
                <button onClick={() => createMutation.mutate()} disabled={!form.title.trim() || createMutation.isPending} className="btn-primary w-full flex items-center justify-center gap-2">
                  {createMutation.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
                  {createMutation.isPending ? "Creating..." : "Create Incident"}
                </button>
              </div>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 space-y-2">
            {isLoading ? <div className="text-center py-12 text-dark-400">Loading...</div>
            : !incidents?.length ? (
              <div className="card empty-state">
                <AlertTriangle className="empty-icon" />
                <p className="empty-text">No incidents recorded</p>
                <p className="empty-hint">Click &quot;New Incident&quot; to create one</p>
              </div>
            ) : (
              <>
                {incidents.map((inc: any) => (
                  <div key={inc.id} onClick={() => setSelectedIncident(inc)}
                    className={`card-hover !p-4 ${selectedIncident?.id === inc.id ? "!border-primary-500/40 ring-1 ring-primary-500/20" : ""}`}>
                    <div className="flex items-center justify-between mb-1.5">
                      <h3 className="text-sm font-medium text-dark-100 truncate flex-1 mr-4">{inc.title}</h3>
                      <div className="flex gap-1.5 flex-shrink-0">
                        <span className={`badge ${sev[inc.severity] || "badge-gray"}`}>{inc.severity}</span>
                        <span className={`badge ${stat[inc.status] || "badge-gray"}`}>{inc.status}</span>
                      </div>
                    </div>
                    {inc.description && <p className="text-xs text-dark-400 truncate">{inc.description}</p>}
                    <p className="text-[11px] text-dark-500 mt-1.5">{new Date(inc.created_at).toLocaleString()}</p>
                  </div>
                ))}
                <div className="pt-2">
                  <button
                    onClick={() => setLimit((v) => Math.min(v + 50, 200))}
                    disabled={limit >= 200}
                    className="btn-secondary w-full text-sm"
                  >
                    {limit >= 200 ? "Max results shown" : "Load more"}
                  </button>
                </div>
              </>
            )}
          </div>

          <div className="card lg:sticky lg:top-8 self-start">
            <h2 className="section-title mb-4">Details</h2>
            {selectedIncident ? (
              <div className="space-y-4">
                <div><p className="text-[10px] uppercase tracking-wider text-dark-500 font-medium">Title</p><p className="text-sm text-dark-100 font-medium mt-1">{selectedIncident.title}</p></div>
                <div>
                  <p className="text-[10px] uppercase tracking-wider text-dark-500 font-medium mb-1.5">Status</p>
                  <select className="input !py-2 text-sm" value={selectedIncident.status}
                    onChange={(e) => updateMutation.mutate({ id: selectedIncident.id, data: { status: e.target.value } })}>
                    <option value="open">Open</option><option value="investigating">Investigating</option><option value="identified">Identified</option>
                    <option value="monitoring">Monitoring</option><option value="resolved">Resolved</option>
                  </select>
                </div>
                {selectedIncident.description && (
                  <div><p className="text-[10px] uppercase tracking-wider text-dark-500 font-medium">Description</p><p className="text-xs text-dark-300 mt-1 leading-relaxed">{selectedIncident.description}</p></div>
                )}
                <div className="border-t border-dark-700/50 pt-4">
                  <p className="text-[10px] uppercase tracking-wider text-dark-500 font-medium mb-3">AI Root Cause Analysis</p>
                  {selectedIncident.ai_summary ? (
                    <div className="bg-dark-950/50 border border-dark-700/30 rounded-xl p-4 prose-chat"><ReactMarkdown>{selectedIncident.ai_summary}</ReactMarkdown></div>
                  ) : (
                    <button onClick={() => rcaMutation.mutate(selectedIncident.id)} disabled={rcaMutation.isPending} className="btn-primary w-full flex items-center justify-center gap-2 text-sm">
                      {rcaMutation.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                      {rcaMutation.isPending ? "Generating..." : "Generate RCA"}
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <div className="empty-state !py-10"><AlertTriangle className="empty-icon !w-10 !h-10" /><p className="empty-text">Select an incident</p></div>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
