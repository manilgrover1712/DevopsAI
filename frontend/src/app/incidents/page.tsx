"use client";

import { useEffect, useMemo, useState, useRef } from "react";
import { useRouter } from "next/navigation";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { incidentsApi, usersApi } from "@/lib/api";
import { useAuthStore } from "@/stores/auth";
import { PageLayout } from "@/components/PageLayout";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { EmptyState } from "@/components/EmptyState";
import { StatCard } from "@/components/ui/StatCard";
import { FilterPill } from "@/components/ui/FilterPill";
import { Drawer } from "@/components/ui/Drawer";
import { FormField } from "@/components/ui/FormField";
import {
  severityBadgeClass,
  severityBadgeVariant,
  severityBarClass,
  severityDotClass,
  incidentStatusBadgeClass,
} from "@/lib/severity";
import {
  Plus, AlertTriangle, Sparkles, X, Loader2, Search,
  Clock, CheckCircle2, Trash2, RefreshCw,
  MessageSquare, Pencil, Bot, User,
  AlertCircle, Flame, Timer, Send,
  UserCheck, ArrowUpDown, ChevronDown, Copy, FileText, Shield,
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
  assigned_to_username?: string;
  ai_summary?: string;
  created_at: string;
  updated_at: string;
  resolved_at?: string;
  creator_username?: string;
  creator_email?: string;
}

interface Comment {
  id: number;
  incident_id: number;
  user_id?: number;
  content: string;
  comment_type: "user" | "system";
  created_at: string;
  author_username?: string;
}

interface Metrics {
  total: number;
  open: number;
  critical_open: number;
  avg_mttr_hours: number;
  severity_distribution: Record<string, number>;
  daily_resolved: Array<{ date: string; count: number }>;
}

interface UserItem {
  id: number;
  username: string;
  email: string;
  role: string;
  permissions?: string[];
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

function systemCommentIcon(content: string) {
  if (content.startsWith("Status changed")) return <ArrowUpDown className="w-3 h-3 text-dark-400" />;
  if (content.startsWith("Severity changed")) return <Flame className="w-3 h-3 text-orange-400" />;
  if (content.startsWith("Assigned") || content.startsWith("Unassigned")) return <UserCheck className="w-3 h-3 text-primary-400" />;
  return <Bot className="w-3 h-3 text-dark-500" />;
}

function buildPostmortem(incident: Incident, comments: Comment[]): string {
  const timeline = comments
    .filter(c => c.comment_type === "system")
    .map(c => `- ${new Date(c.created_at).toISOString().replace("T", " ").slice(0, 16)} UTC: ${c.content}`)
    .join("\n");

  return `# Post-mortem: ${incident.title}

**Severity:** ${incident.severity}
**Status:** ${incident.status}
**Created:** ${new Date(incident.created_at).toISOString().replace("T", " ").slice(0, 16)} UTC
**Resolved:** ${incident.resolved_at ? new Date(incident.resolved_at).toISOString().replace("T", " ").slice(0, 16) + " UTC" : "Ongoing"}
**Duration:** ${duration(incident.created_at, incident.resolved_at)}
**Created by:** ${incident.creator_username ? "@" + incident.creator_username : "unknown"}${incident.assigned_to_username ? `\n**Assigned to:** @${incident.assigned_to_username}` : ""}

## Summary
${incident.description || "_No description provided._"}

## Root Cause Analysis
${incident.ai_summary || "_RCA not yet generated. Use the AI RCA button above to analyse._"}

## Timeline
${timeline || "_No recorded status changes yet._"}

## Impact
_Fill in: what was affected, how many users/services, any data loss?_

## Action Items
- [ ]
- [ ]

## Lessons Learned
_Fill in what could prevent this next time._
`;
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

// ─── Assign dropdown ──────────────────────────────────────────────────────────
function AssignDropdown({ currentAssignedId, onAssign }: {
  currentAssignedId?: number;
  onAssign: (userId: number | null) => void;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  const { data: users = [] } = useQuery<UserItem[]>({
    queryKey: ["users-list"],
    queryFn: () => usersApi.list().then(r => r.data),
    staleTime: 60_000,
  });

  // Only show users who have incidents permission or are admins
  const eligible = users.filter(u =>
    u.role === "admin" || (u.permissions ?? []).includes("incidents")
  );

  useEffect(() => {
    function handler(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  const current = eligible.find(u => u.id === currentAssignedId);

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen(o => !o)}
        className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-dark-700/40 bg-dark-900/40 text-xs text-dark-300 hover:border-dark-600 hover:text-dark-100 transition-all"
      >
        <UserCheck className="w-3 h-3 text-primary-400 flex-shrink-0" />
        {current ? `@${current.username}` : "Unassigned"}
        <ChevronDown className={cn("w-3 h-3 text-dark-500 transition-transform", open && "rotate-180")} />
      </button>
      {open && (
        <div className="absolute left-0 top-full mt-1 w-52 bg-dark-900 border border-dark-700/60 rounded-xl shadow-xl z-50 overflow-hidden">
          <button
            type="button"
            onClick={() => { onAssign(null); setOpen(false); }}
            className="w-full text-left px-3 py-2 text-xs text-dark-400 hover:bg-dark-800 hover:text-dark-200 transition-colors"
          >
            — Unassign
          </button>
          {eligible.map(u => (
            <button
              key={u.id}
              type="button"
              onClick={() => { onAssign(u.id); setOpen(false); }}
              className={cn(
                "w-full text-left px-3 py-2 text-xs transition-colors flex items-center gap-2",
                u.id === currentAssignedId
                  ? "bg-primary-600/20 text-primary-300"
                  : "text-dark-300 hover:bg-dark-800 hover:text-dark-100"
              )}
            >
              <span className="w-5 h-5 rounded-full bg-primary-600/20 border border-primary-500/20 flex items-center justify-center text-[9px] font-bold text-primary-400 flex-shrink-0">
                {u.username[0].toUpperCase()}
              </span>
              <span className="truncate">@{u.username}</span>
              {u.role === "admin" && (
                <Shield className="w-2.5 h-2.5 text-amber-400 ml-auto flex-shrink-0" />
              )}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

// ─── Incident detail panel ────────────────────────────────────────────────────
function IncidentDetail({
  incidentId,
  incidents,
  isAdmin,
  currentUsername,
  onClose,
  onUpdate,
  onDelete,
  onRca,
  onAssign,
  isUpdating,
  isGeneratingRca,
  isAssigning,
}: {
  incidentId: number;
  incidents: Incident[];
  isAdmin: boolean;
  currentUsername: string;
  onClose: () => void;
  onUpdate: (data: Record<string, unknown>) => void;
  onDelete: () => void;
  onRca: () => void;
  onAssign: (userId: number | null) => void;
  isUpdating: boolean;
  isGeneratingRca: boolean;
  isAssigning: boolean;
}) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [editingTitle, setEditingTitle] = useState(false);
  const [editingDescription, setEditingDescription] = useState(false);
  const [titleDraft, setTitleDraft] = useState("");
  const [descDraft, setDescDraft] = useState("");
  const [newComment, setNewComment] = useState("");
  const [showPostmortem, setShowPostmortem] = useState(false);
  const [postmortemDraft, setPostmortemDraft] = useState("");
  const titleInputRef = useRef<HTMLInputElement>(null);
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
    setTimeout(() => { titleSaveFiredRef.current = false; }, 0);
  };
  const handleTitleCancel = () => {
    titleSaveFiredRef.current = true;
    setEditingTitle(false);
    setTimeout(() => { titleSaveFiredRef.current = false; }, 0);
  };
  const handleDescEdit = () => { setDescDraft(desc); setEditingDescription(true); };
  const handleDescSave = () => {
    if (descDraft !== desc) onUpdate({ description: descDraft });
    setEditingDescription(false);
  };
  const handleAddComment = () => {
    const trimmed = newComment.trim();
    if (!trimmed || addCommentMutation.isPending) return;
    addCommentMutation.mutate(trimmed);
  };
  const handleGeneratePostmortem = () => {
    setPostmortemDraft(buildPostmortem(incident, comments));
    setShowPostmortem(true);
  };
  const handleSavePostmortemAsComment = () => {
    if (!postmortemDraft.trim()) return;
    addCommentMutation.mutate(postmortemDraft.trim());
    setShowPostmortem(false);
    toast.success("Post-mortem saved as comment");
  };

  return (
    <Drawer
      open
      onClose={onClose}
      width="lg"
      title={
        editingTitle ? (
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
          <span
            className="cursor-text hover:text-white transition-colors group inline-flex items-start gap-1.5 min-w-0"
            onClick={handleTitleEdit}
            title="Click to edit title"
          >
            <span className="break-words whitespace-normal min-w-0">{incident.title}</span>
            <Pencil className="w-3 h-3 text-dark-600 opacity-0 group-hover:opacity-100 flex-shrink-0 mt-0.5" />
          </span>
        )
      }
      subtitle={
        <span className="inline-flex items-center gap-2 flex-wrap">
          <span className={severityBadgeClass(incident.severity)}>{incident.severity}</span>
          <span className="text-[11px] text-dark-500">{timeAgo(incident.created_at)}</span>
          {incident.resolved_at && (
            <span className="text-[11px] text-success inline-flex items-center gap-1">
              <CheckCircle2 className="w-3 h-3" /> resolved in {duration(incident.created_at, incident.resolved_at)}
            </span>
          )}
        </span>
      }
      footer={
        <>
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
        </>
      }
    >
      <div className="space-y-6">

        {/* Meta — creator + assignee */}
        <div className="flex items-center gap-4 flex-wrap text-xs text-dark-400 bg-dark-900/30 border border-dark-700/30 rounded-xl px-4 py-3">
          <div className="flex items-center gap-1.5">
            <User className="w-3 h-3 text-dark-500" />
            <span>
              Created by{" "}
              <span className="text-dark-200 font-medium">
                {incident.creator_username ? `@${incident.creator_username}` : "unknown"}
              </span>
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <UserCheck className="w-3 h-3 text-dark-500" />
            <span className="mr-1">Assigned to</span>
            {isAdmin ? (
              <AssignDropdown
                currentAssignedId={incident.assigned_to}
                onAssign={onAssign}
              />
            ) : (
              <span className="text-dark-200 font-medium">
                {incident.assigned_to_username ? `@${incident.assigned_to_username}` : "—"}
              </span>
            )}
            {isAssigning && <Loader2 className="w-3 h-3 animate-spin text-primary-400" />}
          </div>
        </div>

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
                      ? severityBadgeVariant(s)
                      : "bg-dark-900/40 border-dark-700/40 text-dark-500 hover:border-dark-600 hover:text-dark-300"
                  )}
                >
                  <span className={cn("w-2 h-2 rounded-full flex-shrink-0", severityDotClass(s))} />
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

        {/* Post-mortem template */}
        <div>
          <div className="flex items-center justify-between mb-2">
            <p className="text-[10px] uppercase tracking-wider text-dark-500 font-medium flex items-center gap-1.5">
              <FileText className="w-3.5 h-3.5 text-dark-400" /> Post-mortem
            </p>
            {!showPostmortem && (
              <button
                type="button"
                onClick={handleGeneratePostmortem}
                className="text-[10px] text-dark-500 hover:text-primary-400 flex items-center gap-1 transition-colors"
              >
                <FileText className="w-3 h-3" /> Generate
              </button>
            )}
          </div>
          {showPostmortem ? (
            <div className="space-y-2">
              <textarea
                className="input h-72 resize-none font-mono text-xs leading-relaxed"
                value={postmortemDraft}
                onChange={e => setPostmortemDraft(e.target.value)}
              />
              <div className="flex gap-2 flex-wrap">
                <button
                  onClick={() => {
                    navigator.clipboard.writeText(postmortemDraft);
                    toast.success("Copied to clipboard");
                  }}
                  className="btn-secondary text-xs !py-1.5 !px-3 flex items-center gap-1.5"
                >
                  <Copy className="w-3 h-3" /> Copy
                </button>
                <button
                  onClick={handleSavePostmortemAsComment}
                  disabled={addCommentMutation.isPending}
                  className="btn-primary text-xs !py-1.5 !px-3 flex items-center gap-1.5"
                >
                  {addCommentMutation.isPending ? <Loader2 className="w-3 h-3 animate-spin" /> : <Send className="w-3 h-3" />}
                  Save as Comment
                </button>
                <button
                  onClick={() => setShowPostmortem(false)}
                  className="btn-secondary text-xs !py-1.5 !px-3"
                >
                  Dismiss
                </button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={handleGeneratePostmortem}
              className="w-full flex items-center justify-center gap-2 py-3 rounded-xl border border-dashed border-dark-700/40 text-dark-500 hover:border-dark-600 hover:text-dark-300 transition-all text-xs"
            >
              <FileText className="w-3.5 h-3.5" />
              Auto-fill post-mortem template from incident data
            </button>
          )}
        </div>

        {/* Activity & Comments */}
        <div>
          <p className="text-[10px] uppercase tracking-wider text-dark-500 font-medium flex items-center gap-1.5 mb-3">
            <MessageSquare className="w-3.5 h-3.5" /> Activity
          </p>
          <div className="space-y-3 mb-3 max-h-56 overflow-y-auto">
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
                    ? systemCommentIcon(comment.content)
                    : <span className="text-[9px] font-bold text-primary-400">
                        {(comment.author_username ?? "?")[0].toUpperCase()}
                      </span>
                  }
                </div>
                <div className="flex-1 min-w-0">
                  {comment.comment_type === "user" && comment.author_username && (
                    <p className="text-[10px] text-dark-500 font-medium mb-0.5">
                      @{comment.author_username}
                    </p>
                  )}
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

      <ConfirmDialog
        open={deleteOpen}
        destructive
        title="Delete incident?"
        message="This removes the incident and its AI analysis permanently."
        confirmLabel="Delete"
        onCancel={() => setDeleteOpen(false)}
        onConfirm={() => { setDeleteOpen(false); onDelete(); }}
      />
    </Drawer>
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
          <FormField label="Title" required>
            <input
              className="input"
              placeholder="Brief description of what's happening"
              value={form.title}
              onChange={e => setForm({ ...form, title: e.target.value })}
              onKeyDown={e => e.key === "Enter" && form.title.trim() && !createMutation.isPending && createMutation.mutate()}
              autoFocus
            />
          </FormField>
          <FormField label="Description">
            <textarea
              className="input h-32 resize-none font-mono text-xs leading-relaxed"
              value={form.description}
              onChange={e => setForm({ ...form, description: e.target.value })}
            />
          </FormField>
          <div>
            <label className="block text-xs font-medium text-dark-300 mb-2">Severity</label>
            <div className="grid grid-cols-4 gap-2">
              {(["critical", "high", "medium", "low"] as Severity[]).map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setForm({ ...form, severity: s })}
                  className={cn(
                    "py-2.5 rounded-xl text-xs font-semibold border capitalize transition-all",
                    form.severity === s
                      ? severityBadgeVariant(s) + " scale-[0.97]"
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
  const isAdmin = user?.role === "admin";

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

  const assignMutation = useMutation({
    mutationFn: ({ id, userId }: { id: number; userId: number | null }) =>
      incidentsApi.assign(id, { user_id: userId }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["incidents"] });
      queryClient.invalidateQueries({ queryKey: ["incident-comments", selectedId] });
      toast.success("Assignment updated");
    },
    onError: () => toast.error("Assignment failed"),
  });

  const handleUpdate = (data: Record<string, unknown>) => {
    if (!selectedId) return;
    updateMutation.mutate({ id: selectedId, data });
  };

  const handleAssign = (userId: number | null) => {
    if (!selectedId) return;
    assignMutation.mutate({ id: selectedId, userId });
  };

  const mttrDisplay =
    metrics.avg_mttr_hours > 0 ? `${Math.round(metrics.avg_mttr_hours)}h` : "N/A";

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

      {/* Stats bar */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-6">
        <StatCard label="Total Incidents" value={metrics.total} icon={AlertCircle} tone="primary" loading={isLoading} />
        <StatCard
          label="Open Incidents"
          value={metrics.open}
          icon={Clock}
          tone={metrics.open > 0 ? "warning" : "success"}
          loading={isLoading}
        />
        <StatCard
          label="Critical Open"
          value={metrics.critical_open}
          icon={Flame}
          tone={metrics.critical_open > 0 ? "danger" : "neutral"}
          loading={isLoading}
        />
        <StatCard label="Avg MTTR" value={mttrDisplay} icon={Timer} tone="info" loading={isLoading} />
      </div>

      {/* Filter bar */}
      <div className="space-y-3 mb-5">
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
        <div className="flex items-center gap-2 flex-wrap">
          {severityPills.map(pill => (
            <FilterPill
              key={pill}
              label={pill === "all" ? "All" : pill.charAt(0).toUpperCase() + pill.slice(1)}
              tone={pill === "all" ? undefined : pill}
              active={severityFilter === pill}
              onClick={() => setSeverityFilter(pill)}
            />
          ))}
          <span className="text-dark-700 mx-1 select-none">|</span>
          {statusPills.map(pill => (
            <FilterPill
              key={pill}
              label={pill === "all" ? "All" : STATUS_LABELS[pill as Status]}
              active={statusFilter === pill}
              onClick={() => setStatusFilter(pill)}
            />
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

      {/* Incident list */}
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
        <div className="card">
          <EmptyState
            icon={AlertTriangle}
            title={(incidents?.length ?? 0) > 0 ? "No incidents match your filters" : "No incidents yet"}
            description={!(incidents?.length) ? "Create one manually or run a Kubernetes scan" : undefined}
            action={
              <button
                onClick={() => setShowCreate(true)}
                className="btn-primary flex items-center gap-2 text-sm"
              >
                <Plus className="w-4 h-4" /> New Incident
              </button>
            }
          />
        </div>
      ) : (
        <div className="space-y-2">
          {filtered.map(inc => {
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
                <div className={cn("absolute left-0 top-0 bottom-0 w-1 rounded-l-xl", severityBarClass(inc.severity))} />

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
                    {/* Show creator when admin, or when incident was created by someone else (assigned to me) */}
                    {inc.creator_username && (isAdmin || inc.creator_username !== user?.username) && (
                      <span className="text-[11px] text-dark-500 flex items-center gap-1">
                        <User className="w-3 h-3" /> @{inc.creator_username}
                      </span>
                    )}
                    {inc.assigned_to_username && (
                      <span className="text-[11px] text-primary-400/70 flex items-center gap-1">
                        <UserCheck className="w-3 h-3" /> @{inc.assigned_to_username}
                      </span>
                    )}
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
                  <span className={severityBadgeClass(inc.severity)}>{inc.severity}</span>
                  <span className={incidentStatusBadgeClass(inc.status)}>{inc.status}</span>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Slide-in detail panel */}
      {selectedId !== null && (
        <IncidentDetail
          incidentId={selectedId}
          incidents={incidents ?? []}
          isAdmin={isAdmin}
          currentUsername={user?.username ?? ""}
          onClose={() => setSelectedId(null)}
          onUpdate={handleUpdate}
          onDelete={() => deleteMutation.mutate(selectedId)}
          onRca={() => rcaMutation.mutate(selectedId)}
          onAssign={handleAssign}
          isUpdating={updateMutation.isPending}
          isGeneratingRca={rcaMutation.isPending}
          isAssigning={assignMutation.isPending}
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
