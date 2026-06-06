"use client";

import { useEffect, useMemo, useState, useRef } from "react";
import { useRouter } from "next/navigation";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { incidentsApi } from "@/lib/api";
import { useAuthStore } from "@/stores/auth";
import { PageLayout } from "@/components/PageLayout";
import {
  Plus, AlertTriangle, Sparkles, X, Loader2, Search,
  Clock, CheckCircle2, Trash2, RefreshCw,
  MessageSquare, Pencil, Bot, User,
  AlertCircle, Flame, Timer, Send,
} from "lucide-react";
import toast from "react-hot-toast";
import { cn } from "@/lib/utils";

// ─── Types ────────────────────────────────────────────────────────────────────
type Severity = "critical" | "high" | "medium" | "low";
type Status = "open" | "investigating" | "identified" | "monitoring" | "resolved";

interface Incident {
  id: number;
  title: string;
  description?: string;
  severity: Severity;
  status: Status;
  assigned_to?: number;
  ai_summary?: string;
  created_at: string;
  updated_at: string;
  resolved_at?: string;
}

interface Comment {
  id: number;
  incident_id: number;
  user_id?: number;
  content: string;
  comment_type: "user" | "system";
  created_at: string;
}

interface Metrics {
  total: number;
  open: number;
  critical_open: number;
  avg_mttr_hours: number;
  severity_distribution: Record<string, number>;
  daily_resolved: Array<{ date: string; count: number }>;
}

// ─── Constants ────────────────────────────────────────────────────────────────
const STATUS_STEPS: Status[] = ["open", "investigating", "identified", "monitoring", "resolved"];

const STATUS_LABELS: Record<Status, string> = {
  open: "Open",
  investigating: "Investigating",
  identified: "Identified",
  monitoring: "Monitoring",
  resolved: "Resolved",
};

const SEV_STYLES: Record<Severity, { badge: string; bar: string; dot: string }> = {
  critical: { badge: "badge-red",    bar: "bg-danger",   dot: "bg-danger" },
  high:     { badge: "badge-orange", bar: "bg-corange",  dot: "bg-corange" },
  medium:   { badge: "badge-yellow", bar: "bg-warning",  dot: "bg-warning" },
  low:      { badge: "badge-green",  bar: "bg-success",  dot: "bg-success" },
};

const STAT_STYLES: Record<Status, string> = {
  open:          "badge-red",
  investigating: "badge-yellow",
  identified:    "badge-blue",
  monitoring:    "badge-purple",
  resolved:      "badge-green",
};

// ─── Helpers ──────────────────────────────────────────────────────────────────
function timeAgo(iso: string) {
  const diff = Date.now() - new Date(iso).getTime();
  const m = Math.floor(diff / 60000);
  if (m < 1) return "just now";
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  return `${Math.floor(h / 24)}d ago`;
}

function duration(start: string, end?: string | null) {
  const diff = (end ? new Date(end) : new Date()).getTime() - new Date(start).getTime();
  const m = Math.floor(diff / 60000);
  if (m < 1) return "<1m";
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ${m % 60}m`;
  return `${Math.floor(h / 24)}d ${h % 24}h`;
}

// ─── Skeleton ─────────────────────────────────────────────────────────────────
function StatSkeleton() {
  return (
    <div className="rounded-xl bg-dark-900/50 border border-dark-700/30 p-4 flex items-center gap-3 animate-pulse">
      <div className="w-10 h-10 rounded-lg bg-dark-700/50" />
      <div className="flex-1">
        <div className="h-3 w-24 bg-dark-700/50 rounded mb-2" />
        <div className="h-6 w-12 bg-dark-700/50 rounded" />
      </div>
    </div>
  );
}

// ─── Confirm Dialog ───────────────────────────────────────────────────────────
function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = "Confirm",
  onCancel,
  onConfirm,
}: {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  if (!open) return null;
  return (
    <div className="modal-overlay" onClick={onCancel}>
      <div className="card w-full max-w-sm" onClick={e => e.stopPropagation()}>
        <h3 className="section-title mb-2">{title}</h3>
        <p className="text-sm text-dark-400 mb-5">{message}</p>
        <div className="flex gap-2 justify-end">
          <button onClick={onCancel} className="btn-secondary text-sm !py-2 !px-4">Cancel</button>
          <button onClick={onConfirm} className="btn-danger text-sm !py-2 !px-4">{confirmLabel}</button>
        </div>
      </div>
    </div>
  );
}

// ─── Status workflow strip ────────────────────────────────────────────────────
function StatusPipeline({ status, onChange, loading }: {
  status: Status;
  onChange: (s: Status) => void;
  loading: boolean;
}) {
  const current = STATUS_STEPS.indexOf(status);
  return (
    <div className="flex items-center gap-0">
      {STATUS_STEPS.map((step, i) => {
        const done = i < current;
        const active = i === current;
        return (
          <button
            key={step}
            type="button"
            disabled={loading}
            onClick={() => step !== status && onChange(step)}
            className={cn(
              "flex-1 flex flex-col items-center gap-1 py-2.5 text-[10px] font-semibold uppercase tracking-wider transition-all",
              "first:rounded-l-xl last:rounded-r-xl border-y border-r first:border-l",
              done  && "bg-primary-600/10 border-primary-500/20 text-primary-400 hover:bg-primary-600/15",
              active && "bg-primary-600/20 border-primary-500/40 text-primary-300",
              !done && !active && "bg-dark-900/40 border-dark-700/40 text-dark-500 hover:border-dark-600 hover:text-dark-300",
              loading && "opacity-50 cursor-not-allowed"
            )}
          >
            {done && <CheckCircle2 className="w-3.5 h-3.5" />}
            {active && <div className="w-1.5 h-1.5 rounded-full bg-primary-400 animate-pulse" />}
            {!done && !active && <div className="w-1.5 h-1.5 rounded-full bg-dark-600" />}
            <span className="hidden sm:inline">{STATUS_LABELS[step]}</span>
            <span className="sm:hidden">{STATUS_LABELS[step].slice(0, 3)}</span>
          </button>
        );
      })}
    </div>
  );
}

// ─── Incident detail panel ────────────────────────────────────────────────────
function IncidentDetail({
  incidentId,
  incidents,
  onClose,
  onUpdate,
  onDelete,
  onRca,
  isUpdating,
  isGeneratingRca,
}: {
  incidentId: number;
  incidents: Incident[];
  onClose: () => void;
  onUpdate: (data: Record<string, unknown>) => void;
  onDelete: () => void;
  onRca: () => void;
  isUpdating: boolean;
  isGeneratingRca: boolean;
}) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [editingTitle, setEditingTitle] = useState(false);
  const [editingDescription, setEditingDescription] = useState(false);
  const [titleDraft, setTitleDraft] = useState("");
  const [descDraft, setDescDraft] = useState("");
  const [newComment, setNewComment] = useState("");
  const titleInputRef = useRef<HTMLInputElement>(null);
  // Prevents duplicate PATCH when both onKeyDown Enter and onBlur fire for the title input.
  const titleSaveFiredRef = useRef(false);

  const incident = incidents.find(i => i.id === incidentId);

  const { data: comments = [] } = useQuery<Comment[]>({
    queryKey: ["incident-comments", incidentId],
    queryFn: () => incidentsApi.listComments(incidentId).then(r => r.data),
    enabled: !!incidentId,
    staleTime: 10_000,
  });

  const addCommentMutation = useMutation({
    mutationFn: (content: string) => incidentsApi.addComment(incidentId, { content }),
    onSuccess: () => {
      setNewComment("");
      queryClient.invalidateQueries({ queryKey: ["incident-comments", incidentId] });
    },
    onError: () => toast.error("Failed to add comment"),
  });

  useEffect(() => {
    if (editingTitle && titleInputRef.current) {
      titleInputRef.current.focus();
      titleInputRef.current.select();
    }
  }, [editingTitle]);

  if (!incident) return null;

  const desc = incident.description ?? "";

  const handleTitleEdit = () => {
    setTitleDraft(incident.title);
    setEditingTitle(true);
  };
  const handleTitleSave = () => {
    if (titleSaveFiredRef.current) return;
    titleSaveFiredRef.current = true;
    if (titleDraft.trim() && titleDraft.trim() !== incident.title) {
      onUpdate({ title: titleDraft.trim() });
    }
    setEditingTitle(false);
    // Reset after a tick so the ref doesn't block a future edit session.
    setTimeout(() => { titleSaveFiredRef.current = false; }, 0);
  };

  const handleTitleCancel = () => {
    titleSaveFiredRef.current = true; // suppress the blur that fires after DOM removal
    setEditingTitle(false);
    setTimeout(() => { titleSaveFiredRef.current = false; }, 0);
  };

  const handleDescEdit = () => {
    setDescDraft(desc);
    setEditingDescription(true);
  };

  const handleDescSave = () => {
    if (descDraft !== desc) {
      onUpdate({ description: descDraft });
    }
    setEditingDescription(false);
  };

  const handleAddComment = () => {
    const trimmed = newComment.trim();
    if (!trimmed || addCommentMutation.isPending) return;
    addCommentMutation.mutate(trimmed);
  };

  return (
    <>
      {/* Overlay */}
      <div className="fixed inset-0 bg-black/40 z-30" onClick={onClose} />

      {/* Panel */}
      <div className="fixed right-0 top-0 h-full w-full md:w-[52%] lg:w-[48%] bg-dark-900 border-l border-dark-700/60 shadow-2xl z-40 flex flex-col overflow-hidden">

        {/* Header */}
        <div className="flex items-start justify-between gap-3 p-5 border-b border-dark-700/50 flex-shrink-0">
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap mb-2">
              <span className={`badge ${SEV_STYLES[incident.severity].badge}`}>{incident.severity}</span>
              <span className="text-[11px] text-dark-500">{timeAgo(incident.created_at)}</span>
              {incident.resolved_at && (
                <span className="text-[11px] text-success flex items-center gap-1">
                  <CheckCircle2 className="w-3 h-3" /> resolved in {duration(incident.created_at, incident.resolved_at)}
                </span>
              )}
            </div>
            {editingTitle ? (
              <input
                ref={titleInputRef}
                className="input text-sm font-semibold !py-1 !px-2"
                value={titleDraft}
                onChange={e => setTitleDraft(e.target.value)}
                onBlur={handleTitleSave}
                onKeyDown={e => {
                  if (e.key === "Enter") handleTitleSave();
                  if (e.key === "Escape") handleTitleCancel();
                }}
              />
            ) : (
              <h2
                className="text-sm font-semibold text-dark-100 leading-snug cursor-text hover:text-white transition-colors group flex items-start gap-1.5 min-w-0"
                onClick={handleTitleEdit}
                title="Click to edit title"
              >
                <span className="break-words min-w-0">{incident.title}</span>
                <Pencil className="w-3 h-3 text-dark-600 opacity-0 group-hover:opacity-100 flex-shrink-0 mt-0.5" />
              </h2>
            )}
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-dark-500 hover:text-dark-200 rounded-lg hover:bg-dark-700/30 flex-shrink-0 mt-0.5"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-6">

          {/* Status workflow */}
          <div>
            <p className="text-[10px] uppercase tracking-wider text-dark-500 font-medium mb-2">Status</p>
            <StatusPipeline
              status={incident.status}
              onChange={(s) => onUpdate({ status: s })}
              loading={isUpdating}
            />
          </div>

          {/* Severity picker */}
          <div>
            <p className="text-[10px] uppercase tracking-wider text-dark-500 font-medium mb-2">Severity</p>
            <div className="flex gap-1.5 flex-wrap">
              {(["critical", "high", "medium", "low"] as Severity[]).map((s) => {
                const st = SEV_STYLES[s];
                const isActive = incident.severity === s;
                return (
                  <button
                    key={s}
                    type="button"
                    onClick={() => s !== incident.severity && onUpdate({ severity: s })}
                    disabled={isUpdating}
                    className={cn(
                      "flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-all",
                      isActive
                        ? st.badge
                        : "bg-dark-900/40 border-dark-700/40 text-dark-500 hover:border-dark-600 hover:text-dark-300"
                    )}
                  >
                    <span className={cn("w-2 h-2 rounded-full flex-shrink-0", st.dot)} />
                    {s.charAt(0).toUpperCase() + s.slice(1)}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Description */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <p className="text-[10px] uppercase tracking-wider text-dark-500 font-medium">Description</p>
              {!editingDescription && (
                <button
                  type="button"
                  onClick={handleDescEdit}
                  className="text-[10px] text-dark-500 hover:text-primary-400 flex items-center gap-1 transition-colors"
                >
                  <Pencil className="w-3 h-3" /> Edit
                </button>
              )}
            </div>
            {editingDescription ? (
              <div className="space-y-2">
                <textarea
                  className="input h-40 resize-none font-mono text-xs leading-relaxed"
                  value={descDraft}
                  onChange={e => setDescDraft(e.target.value)}
                  autoFocus
                />
                <div className="flex gap-2">
                  <button onClick={handleDescSave} className="btn-primary text-xs !py-1.5 !px-3">Save</button>
                  <button onClick={() => setEditingDescription(false)} className="btn-secondary text-xs !py-1.5 !px-3">Cancel</button>
                </div>
              </div>
            ) : desc ? (
              <div className="bg-dark-900/40 border border-dark-700/40 rounded-xl p-4 max-h-48 overflow-y-auto overflow-x-hidden">
                <pre className="text-xs text-dark-200 whitespace-pre-wrap break-words font-sans leading-relaxed">{desc}</pre>
              </div>
            ) : (
              <button
                type="button"
                onClick={handleDescEdit}
                className="w-full py-3 rounded-xl border border-dashed border-dark-700/40 text-dark-500 hover:border-dark-600 hover:text-dark-400 text-xs transition-all"
              >
                + Add description
              </button>
            )}
          </div>

          {/* AI RCA */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <p className="text-[10px] uppercase tracking-wider text-dark-500 font-medium flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-primary-400" /> AI Root Cause Analysis
              </p>
              {incident.ai_summary && (
                <button
                  onClick={onRca}
                  disabled={isGeneratingRca}
                  className="text-[10px] text-dark-500 hover:text-primary-400 flex items-center gap-1 transition-colors"
                >
                  <RefreshCw className={cn("w-3 h-3", isGeneratingRca && "animate-spin")} /> Regenerate
                </button>
              )}
            </div>
            {incident.ai_summary ? (
              <div className="font-mono text-xs bg-dark-950/60 rounded-xl p-4 overflow-y-auto overflow-x-hidden max-h-64 border border-dark-700/40 leading-relaxed text-dark-200 whitespace-pre-wrap break-words">
                {incident.ai_summary}
              </div>
            ) : (
              <button
                onClick={onRca}
                disabled={isGeneratingRca}
                className="w-full flex items-center justify-center gap-2 py-4 rounded-xl border border-dashed border-primary-500/30 text-primary-400 hover:border-primary-500/50 hover:bg-primary-500/5 transition-all text-sm font-medium"
              >
                {isGeneratingRca ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                {isGeneratingRca ? "Analysing incident…" : "Generate AI Root Cause Analysis"}
              </button>
            )}
          </div>

          {/* Activity & Comments */}
          <div>
            <p className="text-[10px] uppercase tracking-wider text-dark-500 font-medium flex items-center gap-1.5 mb-3">
              <MessageSquare className="w-3.5 h-3.5" /> Activity
            </p>
            <div className="space-y-3 mb-3 max-h-48 overflow-y-auto">
              {comments.length === 0 && (
                <p className="text-xs text-dark-600 italic">No activity yet</p>
              )}
              {comments.map(comment => (
                <div key={comment.id} className="flex items-start gap-2">
                  <div className={cn(
                    "w-6 h-6 rounded-full flex items-center justify-center flex-shrink-0 mt-0.5",
                    comment.comment_type === "system"
                      ? "bg-dark-800 border border-dark-700/40"
                      : "bg-primary-600/20 border border-primary-500/20"
                  )}>
                    {comment.comment_type === "system"
                      ? <Bot className="w-3 h-3 text-dark-500" />
                      : <User className="w-3 h-3 text-primary-400" />
                    }
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className={cn(
                      "text-xs leading-relaxed",
                      comment.comment_type === "system" ? "text-dark-500 italic" : "text-dark-200"
                    )}>
                      {comment.content}
                    </p>
                    <p className="text-[10px] text-dark-600 mt-0.5">{timeAgo(comment.created_at)}</p>
                  </div>
                </div>
              ))}
            </div>
            <div className="flex gap-2">
              <input
                className="input text-xs !py-1.5 flex-1"
                placeholder="Add a comment…"
                value={newComment}
                onChange={e => setNewComment(e.target.value)}
                onKeyDown={e => e.key === "Enter" && handleAddComment()}
              />
              <button
                onClick={handleAddComment}
                disabled={!newComment.trim() || addCommentMutation.isPending}
                className="btn-secondary !py-1.5 !px-3 flex items-center gap-1"
              >
                {addCommentMutation.isPending
                  ? <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  : <Send className="w-3.5 h-3.5" />
                }
              </button>
            </div>
          </div>
        </div>

        {/* Footer action bar */}
        <div className="flex items-center justify-between gap-2 p-4 border-t border-dark-700/50 flex-shrink-0">
          <button
            type="button"
            onClick={() => router.push(`/chat?q=${encodeURIComponent(`Help me investigate this incident: ${incident.title}`)}`)}
            className="btn-secondary text-xs flex items-center gap-1.5 !py-2 !px-3"
          >
            <MessageSquare className="w-3.5 h-3.5" /> Ask AI about this &rarr;
          </button>
          <button
            type="button"
            onClick={() => setDeleteOpen(true)}
            className="btn-danger text-xs flex items-center gap-1.5 !py-2 !px-3"
          >
            <Trash2 className="w-3.5 h-3.5" /> Delete
          </button>
          <ConfirmDialog
            open={deleteOpen}
            title="Delete incident?"
            message="This removes the incident and its AI analysis permanently."
            confirmLabel="Delete"
            onCancel={() => setDeleteOpen(false)}
            onConfirm={() => { setDeleteOpen(false); onDelete(); }}
          />
        </div>
      </div>
    </>
  );
}

// ─── Create Incident Modal ────────────────────────────────────────────────────
function CreateIncidentModal({
  onClose,
  onCreated,
}: {
  onClose: () => void;
  onCreated: () => void;
}) {
  const queryClient = useQueryClient();
  const [form, setForm] = useState({
    title: "",
    description: "**What happened:**\n\n**Impact:**\n\n**Steps taken:**",
    severity: "medium" as Severity,
  });

  const createMutation = useMutation({
    mutationFn: () => incidentsApi.create(form),
    onSuccess: () => {
      toast.success("Incident created");
      queryClient.invalidateQueries({ queryKey: ["incidents"] });
      queryClient.invalidateQueries({ queryKey: ["incidents-metrics"] });
      onCreated();
    },
    onError: () => toast.error("Failed to create incident"),
  });

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="card w-full max-w-lg" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-5">
          <h2 className="section-title"><Plus className="w-4 h-4 text-primary-400" /> New Incident</h2>
          <button onClick={onClose} className="text-dark-400 hover:text-dark-100 p-1">
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="space-y-4">
          <div>
            <label className="block text-[10px] uppercase tracking-wider text-dark-500 font-medium mb-1.5">Title *</label>
            <input
              className="input"
              placeholder="Brief description of what's happening"
              value={form.title}
              onChange={e => setForm({ ...form, title: e.target.value })}
              onKeyDown={e => e.key === "Enter" && form.title.trim() && !createMutation.isPending && createMutation.mutate()}
              autoFocus
            />
          </div>
          <div>
            <label className="block text-[10px] uppercase tracking-wider text-dark-500 font-medium mb-1.5">Description</label>
            <textarea
              className="input h-32 resize-none font-mono text-xs leading-relaxed"
              value={form.description}
              onChange={e => setForm({ ...form, description: e.target.value })}
            />
          </div>
          <div>
            <label className="block text-[10px] uppercase tracking-wider text-dark-500 font-medium mb-2">Severity</label>
            <div className="grid grid-cols-4 gap-2">
              {(["critical", "high", "medium", "low"] as Severity[]).map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setForm({ ...form, severity: s })}
                  className={cn(
                    "py-2.5 rounded-xl text-xs font-semibold border capitalize transition-all",
                    form.severity === s
                      ? SEV_STYLES[s].badge + " scale-[0.97]"
                      : "bg-dark-900/40 border-dark-700/40 text-dark-400 hover:border-dark-600 hover:text-dark-200"
                  )}
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
          <div className="flex gap-2 pt-1">
            <button
              onClick={() => createMutation.mutate()}
              disabled={!form.title.trim() || createMutation.isPending}
              className="btn-primary flex-1 flex items-center justify-center gap-2"
            >
              {createMutation.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
              {createMutation.isPending ? "Creating…" : "Create Incident"}
            </button>
            <button onClick={onClose} className="btn-secondary !px-4">Cancel</button>
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── Main page ────────────────────────────────────────────────────────────────
export default function IncidentsPage() {
  const router = useRouter();
  const { fetchUser, user } = useAuthStore();
  const queryClient = useQueryClient();

  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [search, setSearch] = useState("");
  const [severityFilter, setSeverityFilter] = useState<Severity | "all">("all");
  const [statusFilter, setStatusFilter] = useState<Status | "all">("all");
  const [showCreate, setShowCreate] = useState(false);

  useEffect(() => {
    if (!localStorage.getItem("token")) { router.push("/login"); return; }
    fetchUser();
  }, [fetchUser, router]);

  const { data: incidents, isLoading } = useQuery<Incident[]>({
    queryKey: ["incidents"],
    queryFn: () => incidentsApi.list({ limit: 200 }).then(r => r.data),
    staleTime: 30_000,
    enabled: !!user,
    refetchInterval: 60_000,
  });

  const { data: metricsData } = useQuery<Metrics | null>({
    queryKey: ["incidents-metrics"],
    queryFn: () =>
      incidentsApi.getMetrics().then(r => r.data as Metrics).catch(() => null),
    staleTime: 60_000,
    enabled: !!user,
  });

  // Compute fallback metrics from list data
  const computedMetrics = useMemo(() => {
    const list = incidents ?? [];
    const total = list.length;
    const open = list.filter(i => i.status !== "resolved").length;
    const critical_open = list.filter(
      i => i.severity === "critical" && i.status !== "resolved"
    ).length;
    const resolved = list.filter(i => i.status === "resolved" && i.resolved_at);
    const mttrs = resolved.map(i =>
      (new Date(i.resolved_at!).getTime() - new Date(i.created_at).getTime()) / 3600000
    );
    const avg_mttr_hours =
      mttrs.length ? mttrs.reduce((a, b) => a + b, 0) / mttrs.length : 0;
    return { total, open, critical_open, avg_mttr_hours };
  }, [incidents]);

  const metrics = metricsData ?? computedMetrics;

  // Client-side filter
  const filtered = useMemo(() => {
    return (incidents ?? []).filter(i => {
      if (severityFilter !== "all" && i.severity !== severityFilter) return false;
      if (statusFilter !== "all" && i.status !== statusFilter) return false;
      if (search) {
        const q = search.toLowerCase();
        return (
          i.title.toLowerCase().includes(q) ||
          (i.description?.toLowerCase().includes(q) ?? false)
        );
      }
      return true;
    });
  }, [incidents, severityFilter, statusFilter, search]);

  const updateMutation = useMutation({
    mutationFn: ({ id, data }: { id: number; data: Record<string, unknown> }) =>
      incidentsApi.update(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["incidents"] });
      queryClient.invalidateQueries({ queryKey: ["incidents-metrics"] });
    },
    onError: () => toast.error("Update failed"),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => incidentsApi.remove(id),
    onSuccess: () => {
      toast.success("Incident deleted");
      setSelectedId(null);
      queryClient.invalidateQueries({ queryKey: ["incidents"] });
      queryClient.invalidateQueries({ queryKey: ["incidents-metrics"] });
    },
    onError: () => toast.error("Delete failed"),
  });

  const rcaMutation = useMutation({
    mutationFn: (id: number) => incidentsApi.generateRca(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["incidents"] });
      toast.success("RCA generated");
    },
    onError: () => toast.error("RCA generation failed"),
  });

  const handleUpdate = (data: Record<string, unknown>) => {
    if (!selectedId) return;
    updateMutation.mutate({ id: selectedId, data });
  };

  const mttrDisplay =
    metrics.avg_mttr_hours > 0 ? `${Math.round(metrics.avg_mttr_hours)}h` : "N/A";

  const statCards = [
    {
      label: "Total Incidents",
      value: isLoading ? null : metrics.total,
      icon: AlertCircle,
      color: "text-cpurple",
      iconBg: "bg-cpurple/10",
    },
    {
      label: "Open Incidents",
      value: isLoading ? null : metrics.open,
      icon: Clock,
      color: metrics.open > 0 ? "text-corange" : "text-success",
      iconBg: metrics.open > 0 ? "bg-corange/10" : "bg-success/10",
    },
    {
      label: "Critical Open",
      value: isLoading ? null : metrics.critical_open,
      icon: Flame,
      color: metrics.critical_open > 0 ? "text-danger" : "text-dark-400",
      iconBg: metrics.critical_open > 0 ? "bg-danger/10" : "bg-dark-700/20",
    },
    {
      label: "Avg MTTR",
      value: isLoading ? null : mttrDisplay,
      icon: Timer,
      color: "text-info",
      iconBg: "bg-info/10",
    },
  ];

  const severityPills: Array<Severity | "all"> = ["all", "critical", "high", "medium", "low"];
  const statusPills: Array<Status | "all"> = [
    "all", "open", "investigating", "identified", "monitoring", "resolved",
  ];

  return (
    <PageLayout>

        {/* Header */}
        <div className="page-header flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="page-title">Incidents</h1>
            <p className="page-subtitle">
              Track, triage, and resolve infrastructure incidents with AI assistance
            </p>
          </div>
          <button
            onClick={() => setShowCreate(true)}
            className="btn-primary flex items-center gap-2 text-sm self-start"
          >
            <Plus className="w-4 h-4" /> New Incident
          </button>
        </div>

        {/* Zone 1 — Stats bar */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-6">
          {statCards.map(s =>
            isLoading ? (
              <StatSkeleton key={s.label} />
            ) : (
              <div
                key={s.label}
                className="rounded-xl bg-dark-900/50 border border-dark-700/30 p-4 flex items-center gap-3"
              >
                <div
                  className={cn(
                    "w-10 h-10 rounded-lg flex items-center justify-center flex-shrink-0",
                    s.iconBg
                  )}
                >
                  <s.icon className={cn("w-5 h-5", s.color)} />
                </div>
                <div>
                  <p className="text-[10px] uppercase tracking-wider text-dark-500 font-medium">
                    {s.label}
                  </p>
                  <p className={cn("text-2xl font-bold mt-0.5", s.color)}>
                    {s.value ?? "—"}
                  </p>
                </div>
              </div>
            )
          )}
        </div>

        {/* Zone 2 — Filter bar */}
        <div className="space-y-3 mb-5">
          {/* Search + count row */}
          <div className="flex items-center gap-3">
            <div className="relative flex-1 min-w-0 max-w-sm">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-dark-500" />
              <input
                type="text"
                className="input !pl-9 !py-2 text-sm"
                placeholder="Search incidents…"
                value={search}
                onChange={e => setSearch(e.target.value)}
              />
            </div>
            <span className="ml-auto text-xs text-dark-500 tabular-nums whitespace-nowrap">
              {filtered.length} incident{filtered.length !== 1 && "s"}
            </span>
          </div>
          {/* Severity + status pills */}
          <div className="flex items-center gap-1.5 flex-wrap">
            {severityPills.map(pill => (
              <button
                key={pill}
                type="button"
                onClick={() => setSeverityFilter(pill)}
                className={cn(
                  "px-3 py-1 rounded-full text-xs font-medium border transition-all capitalize",
                  severityFilter === pill
                    ? "bg-primary-600/20 border-primary-500/40 text-primary-300"
                    : "bg-dark-900/40 border-dark-700/40 text-dark-500 hover:border-dark-600 hover:text-dark-300"
                )}
              >
                {pill === "all" ? "All" : pill}
              </button>
            ))}
            <span className="text-dark-700 mx-1 select-none">|</span>
            {statusPills.map(pill => (
              <button
                key={pill}
                type="button"
                onClick={() => setStatusFilter(pill)}
                className={cn(
                  "px-3 py-1 rounded-full text-xs font-medium border transition-all capitalize",
                  statusFilter === pill
                    ? "bg-primary-600/20 border-primary-500/40 text-primary-300"
                    : "bg-dark-900/40 border-dark-700/40 text-dark-500 hover:border-dark-600 hover:text-dark-300"
                )}
              >
                {pill === "all" ? "All" : pill}
              </button>
            ))}
            {(search || severityFilter !== "all" || statusFilter !== "all") && (
              <button
                type="button"
                onClick={() => {
                  setSearch("");
                  setSeverityFilter("all");
                  setStatusFilter("all");
                }}
                className="text-xs text-dark-500 hover:text-dark-200 flex items-center gap-1 transition-colors ml-1"
              >
                <X className="w-3 h-3" /> Clear
              </button>
            )}
          </div>
        </div>

        {/* Zone 2 — Incident list */}
        {isLoading ? (
          <div className="space-y-2">
            {[1, 2, 3, 4].map(n => (
              <div
                key={n}
                className="rounded-xl bg-dark-900/40 border border-dark-700/20 p-4 animate-pulse"
              >
                <div className="flex items-center gap-3">
                  <div className="flex-1 space-y-2">
                    <div className="h-4 w-2/3 bg-dark-700/50 rounded" />
                    <div className="h-3 w-1/2 bg-dark-700/30 rounded" />
                  </div>
                  <div className="space-y-1">
                    <div className="h-5 w-16 bg-dark-700/40 rounded-full" />
                    <div className="h-5 w-16 bg-dark-700/40 rounded-full" />
                  </div>
                </div>
              </div>
            ))}
          </div>
        ) : !filtered.length ? (
          <div className="card empty-state !py-16">
            <AlertTriangle className="empty-icon" />
            <p className="empty-text">
              {(incidents?.length ?? 0) > 0
                ? "No incidents match your filters"
                : "No incidents yet"}
            </p>
            {!(incidents?.length) && (
              <p className="empty-hint">Create one manually or run a Kubernetes scan</p>
            )}
            <button
              onClick={() => setShowCreate(true)}
              className="btn-primary mt-4 flex items-center gap-2 text-sm"
            >
              <Plus className="w-4 h-4" /> New Incident
            </button>
          </div>
        ) : (
          <div className="space-y-2">
            {filtered.map(inc => {
              const sev = SEV_STYLES[inc.severity] ?? SEV_STYLES.medium;
              const isSelected = selectedId === inc.id;
              return (
                <div
                  key={inc.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => setSelectedId(isSelected ? null : inc.id)}
                  onKeyDown={e =>
                    (e.key === "Enter" || e.key === " ") &&
                    setSelectedId(isSelected ? null : inc.id)
                  }
                  className={cn(
                    "relative flex items-start gap-3 p-4 rounded-xl border cursor-pointer transition-all",
                    isSelected
                      ? "bg-dark-800/80 border-primary-500/30 ring-1 ring-primary-500/20"
                      : "bg-dark-900/40 hover:bg-dark-900/70 border-dark-700/20"
                  )}
                >
                  {/* Left severity color bar */}
                  <div className={cn("absolute left-0 top-0 bottom-0 w-1 rounded-l-xl", sev.bar)} />

                  {/* Content */}
                  <div className="flex-1 min-w-0 pl-2">
                    <p className="font-medium text-dark-100 text-sm leading-snug mb-1 break-words">
                      {inc.title}
                    </p>
                    {inc.description && (
                      <p className="text-xs text-dark-400 line-clamp-2 break-words">{inc.description}</p>
                    )}
                    <div className="flex items-center gap-3 mt-2 flex-wrap">
                      <span className="text-[11px] text-dark-500 flex items-center gap-1">
                        <Clock className="w-3 h-3" /> {timeAgo(inc.created_at)}
                      </span>
                      {inc.ai_summary && (
                        <span className="badge badge-purple text-[10px] !py-0.5 !px-2">
                          RCA
                        </span>
                      )}
                      {inc.resolved_at && (
                        <span className="text-[11px] text-success/80 flex items-center gap-1">
                          <CheckCircle2 className="w-3 h-3" /> resolved in{" "}
                          {duration(inc.created_at, inc.resolved_at)}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Right badges */}
                  <div className="flex flex-col items-end gap-1.5 flex-shrink-0 ml-2">
                    <span className={`badge ${sev.badge}`}>{inc.severity}</span>
                    <span className={`badge ${STAT_STYLES[inc.status] ?? "badge-gray"}`}>
                      {inc.status}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Zone 3 — Slide-in detail panel */}
        {selectedId !== null && (
          <IncidentDetail
            incidentId={selectedId}
            incidents={incidents ?? []}
            onClose={() => setSelectedId(null)}
            onUpdate={handleUpdate}
            onDelete={() => deleteMutation.mutate(selectedId)}
            onRca={() => rcaMutation.mutate(selectedId)}
            isUpdating={updateMutation.isPending}
            isGeneratingRca={rcaMutation.isPending}
          />
        )}

        {/* Create Incident Modal */}
        {showCreate && (
          <CreateIncidentModal
            onClose={() => setShowCreate(false)}
            onCreated={() => setShowCreate(false)}
          />
        )}
    </PageLayout>
  );
}
