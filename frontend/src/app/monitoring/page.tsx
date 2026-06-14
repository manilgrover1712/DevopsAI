"use client";

import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  monitorsApi, projectsApi,
  type EndpointMonitor, type MonitorProject,
} from "@/lib/api";
import { PageLayout } from "@/components/PageLayout";
import { StatCard } from "@/components/ui/StatCard";
import { Drawer } from "@/components/ui/Drawer";
import { FormField } from "@/components/ui/FormField";
import { EmptyState } from "@/components/EmptyState";
import {
  ShieldCheck, Activity, Plus, RefreshCw, Trash2,
  ToggleLeft, ToggleRight, ExternalLink, Clock,
  CheckCircle2, XCircle, Loader2, Lock, Wifi, WifiOff,
  TrendingDown, Zap, ChevronDown, ChevronRight, FolderOpen,
  Pencil, MoreHorizontal, AlertTriangle, Search, X,
} from "lucide-react";
import toast from "react-hot-toast";
import { cn } from "@/lib/utils";

// ─── Helpers ─────────────────────────────────────────────────────────────────

function statusColor(s: EndpointMonitor["last_status"]) {
  return s === "up" ? "text-success" : s === "down" ? "text-danger" : s === "degraded" ? "text-warning" : "text-dark-500";
}

function statusBg(s: EndpointMonitor["last_status"]) {
  return s === "up" ? "bg-success/10 border-success/20"
    : s === "down" ? "bg-danger/10 border-danger/30"
    : s === "degraded" ? "bg-warning/10 border-warning/20"
    : "bg-dark-700/30 border-dark-600/30";
}

function worstStatus(monitors: EndpointMonitor[]): EndpointMonitor["last_status"] {
  if (monitors.some((m) => m.enabled && m.last_status === "down")) return "down";
  if (monitors.some((m) => m.enabled && m.last_status === "degraded")) return "degraded";
  if (monitors.some((m) => m.enabled && m.last_status === "up")) return "up";
  return "unknown";
}

function StatusDot({ status }: { status: EndpointMonitor["last_status"] }) {
  const base = "w-2 h-2 rounded-full flex-shrink-0";
  return status === "up" ? <span className={cn(base, "bg-success")} />
    : status === "down" ? <span className={cn(base, "bg-danger animate-pulse")} />
    : status === "degraded" ? <span className={cn(base, "bg-warning animate-pulse")} />
    : <span className={cn(base, "bg-dark-500")} />;
}

function StatusIcon({ status }: { status: EndpointMonitor["last_status"] }) {
  return status === "up" ? <CheckCircle2 className="w-4 h-4 text-success" />
    : status === "down" ? <XCircle className="w-4 h-4 text-danger" />
    : status === "degraded" ? <TrendingDown className="w-4 h-4 text-warning" />
    : <Loader2 className="w-4 h-4 text-dark-500 animate-spin" />;
}

function certBadge(days: number | null) {
  if (days === null) return null;
  if (days <= 1) return { label: `SSL ${days}d`, cls: "bg-danger/15 text-danger border-danger/30" };
  if (days <= 7) return { label: `SSL ${days}d`, cls: "bg-warning/15 text-warning border-warning/30" };
  if (days <= 30) return { label: `SSL ${days}d`, cls: "bg-yellow-500/15 text-yellow-400 border-yellow-500/30" };
  return { label: `SSL ${days}d`, cls: "bg-success/10 text-success border-success/20" };
}

function timeAgo(dt: string | null) {
  if (!dt) return "never";
  const s = Math.floor((Date.now() - new Date(dt).getTime()) / 1000);
  if (s < 60) return `${s}s ago`;
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  return `${Math.floor(s / 3600)}h ago`;
}

// ─── Monitor row ─────────────────────────────────────────────────────────────

function MonitorRow({
  monitor, onDelete, onToggle, onCheck, checking,
}: {
  monitor: EndpointMonitor;
  onDelete: (id: number) => void;
  onToggle: (m: EndpointMonitor) => void;
  onCheck: (id: number) => void;
  checking: boolean;
}) {
  const cert = certBadge(monitor.last_cert_expiry_days);
  const st = monitor.enabled ? monitor.last_status : "unknown";

  return (
    <div className={cn(
      "flex items-center gap-3 rounded-xl px-3 py-2.5 border transition-all group",
      monitor.enabled ? statusBg(st) : "bg-dark-800/20 border-dark-700/20 opacity-60"
    )}>
      <StatusIcon status={st} />

      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-sm font-medium text-dark-100 truncate">{monitor.name}</span>
          {cert && (
            <span className={cn("text-[10px] font-medium px-1.5 py-0.5 rounded-full border flex items-center gap-1", cert.cls)}>
              <Lock className="w-2.5 h-2.5" />{cert.label}
            </span>
          )}
          {!monitor.enabled && (
            <span className="text-[10px] text-dark-500 border border-dark-700/40 rounded-full px-1.5 py-0.5">paused</span>
          )}
          {monitor.open_incident_id && (
            <span className="text-[10px] text-danger flex items-center gap-1">
              <AlertTriangle className="w-2.5 h-2.5" />#{monitor.open_incident_id}
            </span>
          )}
        </div>
        <div className="flex items-center gap-3 mt-0.5 text-[11px] text-dark-500">
          <a href={monitor.url} target="_blank" rel="noopener noreferrer"
            className="hover:text-primary-400 truncate flex items-center gap-1 transition-colors max-w-[220px]">
            {monitor.url}<ExternalLink className="w-2.5 h-2.5 flex-shrink-0" />
          </a>
          {monitor.last_response_time_ms != null && (
            <span className="flex items-center gap-0.5"><Zap className="w-2.5 h-2.5" />{monitor.last_response_time_ms}ms</span>
          )}
          <span className="flex items-center gap-0.5"><Clock className="w-2.5 h-2.5" />{timeAgo(monitor.last_checked_at)}</span>
        </div>
        {monitor.last_error && st === "down" && (
          <p className="mt-1 text-[11px] text-danger/80 truncate">{monitor.last_error}</p>
        )}
      </div>

      <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity">
        <button onClick={() => onCheck(monitor.id)} disabled={checking}
          className="p-1.5 text-dark-500 hover:text-primary-400 hover:bg-primary-500/10 rounded-lg transition-all disabled:opacity-40"
          title="Check now">
          <RefreshCw className={cn("w-3 h-3", checking && "animate-spin")} />
        </button>
        <button onClick={() => onToggle(monitor)}
          className="p-1.5 text-dark-500 hover:text-dark-200 hover:bg-dark-700/40 rounded-lg transition-all"
          title={monitor.enabled ? "Pause" : "Enable"}>
          {monitor.enabled
            ? <ToggleRight className="w-3.5 h-3.5 text-success" />
            : <ToggleLeft className="w-3.5 h-3.5" />}
        </button>
        <button onClick={() => onDelete(monitor.id)}
          className="p-1.5 text-dark-500 hover:text-danger hover:bg-danger/10 rounded-lg transition-all"
          title="Delete">
          <Trash2 className="w-3 h-3" />
        </button>
      </div>
    </div>
  );
}

// ─── Project card ─────────────────────────────────────────────────────────────

function ProjectCard({
  project, onAddMonitor, onDeleteProject, onRenameProject,
  onDeleteMonitor, onToggleMonitor, onCheckMonitor, checkingId,
}: {
  project: MonitorProject;
  onAddMonitor: (projectId: number) => void;
  onDeleteProject: (id: number) => void;
  onRenameProject: (p: MonitorProject) => void;
  onDeleteMonitor: (id: number) => void;
  onToggleMonitor: (m: EndpointMonitor) => void;
  onCheckMonitor: (id: number) => void;
  checkingId: number | null;
}) {
  const [open, setOpen] = useState(true);
  const ws = worstStatus(project.monitors);
  const upN = project.monitors.filter((m) => m.enabled && m.last_status === "up").length;
  const downN = project.monitors.filter((m) => m.enabled && m.last_status === "down").length;
  const total = project.monitors.length;

  return (
    <div className="rounded-2xl border border-dark-700/50 bg-dark-800/40 overflow-hidden">
      {/* Project header */}
      <div
        className="flex items-center gap-3 px-4 py-3 cursor-pointer hover:bg-dark-700/20 transition-colors select-none"
        onClick={() => setOpen((o) => !o)}
      >
        <StatusDot status={ws} />
        <FolderOpen className="w-4 h-4 text-dark-400 flex-shrink-0" />
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <span className="font-semibold text-dark-100 text-sm">{project.name}</span>
            <span className="text-[11px] text-dark-500">{total} monitor{total !== 1 ? "s" : ""}</span>
            {downN > 0 && (
              <span className="text-[10px] font-medium px-1.5 py-0.5 rounded-full bg-danger/15 text-danger border border-danger/30">
                {downN} down
              </span>
            )}
            {downN === 0 && upN > 0 && (
              <span className="text-[10px] font-medium px-1.5 py-0.5 rounded-full bg-success/10 text-success border border-success/20">
                {upN} up
              </span>
            )}
          </div>
          {project.description && (
            <p className="text-[11px] text-dark-500 truncate mt-0.5">{project.description}</p>
          )}
        </div>

        {/* Project actions */}
        <div className="flex items-center gap-1 flex-shrink-0" onClick={(e) => e.stopPropagation()}>
          <button
            onClick={() => onAddMonitor(project.id)}
            className="p-1.5 text-dark-500 hover:text-primary-400 hover:bg-primary-500/10 rounded-lg transition-all"
            title="Add monitor to project"
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={() => onRenameProject(project)}
            className="p-1.5 text-dark-500 hover:text-dark-200 hover:bg-dark-700/40 rounded-lg transition-all"
            title="Rename project"
          >
            <Pencil className="w-3 h-3" />
          </button>
          <button
            onClick={() => onDeleteProject(project.id)}
            className="p-1.5 text-dark-500 hover:text-danger hover:bg-danger/10 rounded-lg transition-all"
            title="Delete project"
          >
            <Trash2 className="w-3 h-3" />
          </button>
        </div>

        {open
          ? <ChevronDown className="w-4 h-4 text-dark-500 flex-shrink-0" />
          : <ChevronRight className="w-4 h-4 text-dark-500 flex-shrink-0" />}
      </div>

      {/* Monitors list */}
      {open && (
        <div className="px-4 pb-3 space-y-1.5 border-t border-dark-700/30 pt-3">
          {project.monitors.length === 0 ? (
            <div className="flex flex-col items-center py-6 text-center">
              <p className="text-sm text-dark-500">No monitors in this project yet.</p>
              <button
                onClick={() => onAddMonitor(project.id)}
                className="mt-2 text-xs text-primary-400 hover:text-primary-300 flex items-center gap-1 transition-colors"
              >
                <Plus className="w-3 h-3" /> Add first monitor
              </button>
            </div>
          ) : (
            project.monitors.map((m) => (
              <MonitorRow
                key={m.id}
                monitor={m}
                onDelete={onDeleteMonitor}
                onToggle={onToggleMonitor}
                onCheck={onCheckMonitor}
                checking={checkingId === m.id}
              />
            ))
          )}
        </div>
      )}
    </div>
  );
}

// ─── Add Monitor Drawer ───────────────────────────────────────────────────────

function AddMonitorDrawer({
  open, onClose, projects, defaultProjectId, onSubmit, pending,
}: {
  open: boolean;
  onClose: () => void;
  projects: MonitorProject[];
  defaultProjectId: number | null;
  onSubmit: (data: { name: string; url: string; check_interval_seconds: number; project_id: number | null }) => void;
  pending: boolean;
}) {
  const [form, setForm] = useState({
    name: "",
    url: "",
    check_interval_seconds: "300",
    project_id: defaultProjectId != null ? String(defaultProjectId) : "",
  });

  // Sync default when drawer opens
  const handleOpen = () => {
    setForm((f) => ({ ...f, project_id: defaultProjectId != null ? String(defaultProjectId) : "" }));
  };

  const handleSubmit = () => {
    if (!form.name.trim() || !form.url.trim()) { toast.error("Name and URL are required"); return; }
    onSubmit({
      name: form.name.trim(),
      url: form.url.trim(),
      check_interval_seconds: parseInt(form.check_interval_seconds) || 300,
      project_id: form.project_id ? parseInt(form.project_id) : null,
    });
  };

  return (
    <Drawer
      open={open}
      onClose={onClose}
      title="Add Endpoint Monitor"
      width="md"
      footer={
        <div className="flex gap-3">
          <button onClick={onClose} className="btn-ghost flex-1">Cancel</button>
          <button onClick={handleSubmit} disabled={pending}
            className="btn-primary flex-1 flex items-center justify-center gap-2">
            {pending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
            Add Monitor
          </button>
        </div>
      }
    >
      <div className="space-y-4">
        <FormField label="Display Name" required>
          <input className="input w-full" placeholder="Homepage / API Health"
            value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} />
        </FormField>
        <FormField label="URL" required hint="Full URL — https://example.com/health">
          <input className="input w-full" placeholder="https://example.com"
            value={form.url} onChange={(e) => setForm((f) => ({ ...f, url: e.target.value }))} />
        </FormField>
        <FormField label="Project" hint="Leave blank to keep ungrouped">
          <select className="input w-full"
            value={form.project_id}
            onChange={(e) => setForm((f) => ({ ...f, project_id: e.target.value }))}>
            <option value="">— Ungrouped —</option>
            {projects.map((p) => (
              <option key={p.id} value={String(p.id)}>{p.name}</option>
            ))}
          </select>
        </FormField>
        <FormField label="Check Interval">
          <select className="input w-full" value={form.check_interval_seconds}
            onChange={(e) => setForm((f) => ({ ...f, check_interval_seconds: e.target.value }))}>
            <option value="60">Every 1 minute</option>
            <option value="300">Every 5 minutes</option>
            <option value="600">Every 10 minutes</option>
            <option value="1800">Every 30 minutes</option>
            <option value="3600">Every 1 hour</option>
          </select>
        </FormField>
        <div className="p-3 rounded-xl bg-dark-800/50 border border-dark-700/40 text-xs text-dark-400 space-y-1">
          <p className="font-medium text-dark-300">What gets checked:</p>
          <p>• HTTP/S reachability + status code</p>
          <p>• Response time (alerts if &gt; 3 s)</p>
          <p>• SSL certificate expiry (30 / 7 / 1 day warnings)</p>
          <p>• Incidents auto-created when something goes down</p>
        </div>
      </div>
    </Drawer>
  );
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function MonitoringPage() {
  const qc = useQueryClient();
  const [monitorDrawer, setMonitorDrawer] = useState(false);
  const [projectDrawer, setProjectDrawer] = useState(false);
  const [editProject, setEditProject] = useState<MonitorProject | null>(null);
  const [addToProjectId, setAddToProjectId] = useState<number | null>(null);
  const [checkingId, setCheckingId] = useState<number | null>(null);
  const [projectForm, setProjectForm] = useState({ name: "", description: "" });
  const [search, setSearch] = useState("");

  // ── Queries ──────────────────────────────────────────────────────────────
  const { data: projects = [], isLoading: projectsLoading } = useQuery<MonitorProject[]>({
    queryKey: ["monitor-projects"],
    queryFn: async () => (await projectsApi.list()).data,
    refetchInterval: 30_000,
  });

  const { data: allMonitors = [], isLoading: monitorsLoading } = useQuery<EndpointMonitor[]>({
    queryKey: ["monitors"],
    queryFn: async () => (await monitorsApi.list()).data,
    refetchInterval: 30_000,
  });

  const isLoading = projectsLoading || monitorsLoading;

  const matchesSearch = (m: EndpointMonitor) => {
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return m.name.toLowerCase().includes(q) || m.url.toLowerCase().includes(q);
  };

  const ungrouped = allMonitors.filter((m) => m.project_id == null && matchesSearch(m));

  const filteredProjects = projects
    .map((p) => ({ ...p, monitors: p.monitors.filter(matchesSearch) }))
    .filter((p) => !search.trim() || p.monitors.length > 0);

  // ── Mutations ─────────────────────────────────────────────────────────────
  const createMonitor = useMutation({
    mutationFn: monitorsApi.create,
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["monitors"] }); qc.invalidateQueries({ queryKey: ["monitor-projects"] }); setMonitorDrawer(false); toast.success("Monitor added"); },
    onError: () => toast.error("Failed to add monitor"),
  });

  const deleteMonitor = useMutation({
    mutationFn: monitorsApi.remove,
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["monitors"] }); qc.invalidateQueries({ queryKey: ["monitor-projects"] }); toast.success("Monitor removed"); },
  });

  const toggleMonitor = useMutation({
    mutationFn: ({ id, enabled }: { id: number; enabled: boolean }) => monitorsApi.update(id, { enabled }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["monitors"] }); qc.invalidateQueries({ queryKey: ["monitor-projects"] }); },
  });

  const checkMonitor = useMutation({
    mutationFn: monitorsApi.check,
    onSuccess: (res) => {
      qc.invalidateQueries({ queryKey: ["monitors"] }); qc.invalidateQueries({ queryKey: ["monitor-projects"] });
      setCheckingId(null);
      res.data.is_up ? toast.success("Check passed") : toast.error(`Down: ${res.data.error ?? `HTTP ${res.data.status_code}`}`);
    },
    onError: () => { setCheckingId(null); toast.error("Check failed"); },
  });

  const createProject = useMutation({
    mutationFn: projectsApi.create,
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["monitor-projects"] }); setProjectDrawer(false); setProjectForm({ name: "", description: "" }); toast.success("Project created"); },
    onError: () => toast.error("Failed to create project"),
  });

  const updateProject = useMutation({
    mutationFn: ({ id, data }: { id: number; data: { name?: string; description?: string } }) => projectsApi.update(id, data),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["monitor-projects"] }); setEditProject(null); toast.success("Project updated"); },
  });

  const deleteProject = useMutation({
    mutationFn: projectsApi.remove,
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["monitor-projects"] }); qc.invalidateQueries({ queryKey: ["monitors"] }); toast.success("Project deleted — monitors moved to ungrouped"); },
  });

  // ── Handlers ──────────────────────────────────────────────────────────────
  const openAddMonitor = (projectId: number | null = null) => {
    setAddToProjectId(projectId);
    setMonitorDrawer(true);
  };

  const openEditProject = (p: MonitorProject) => {
    setEditProject(p);
    setProjectForm({ name: p.name, description: p.description ?? "" });
    setProjectDrawer(true);
  };

  const handleProjectSubmit = () => {
    if (!projectForm.name.trim()) { toast.error("Project name is required"); return; }
    if (editProject) {
      updateProject.mutate({ id: editProject.id, data: { name: projectForm.name.trim(), description: projectForm.description.trim() || undefined } });
    } else {
      createProject.mutate({ name: projectForm.name.trim(), description: projectForm.description.trim() || undefined });
    }
  };

  // ── Stats ──────────────────────────────────────────────────────────────────
  const totalMonitors = allMonitors.length;
  const upCount = allMonitors.filter((m) => m.enabled && m.last_status === "up").length;
  const downCount = allMonitors.filter((m) => m.enabled && m.last_status === "down").length;
  const certWarn = allMonitors.filter((m) => m.last_cert_expiry_days != null && m.last_cert_expiry_days <= 30).length;

  return (
    <PageLayout>
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-dark-100">Health Monitoring</h1>
          <p className="text-sm text-dark-400 mt-0.5">SSL certificates · endpoint uptime · response time</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => { setEditProject(null); setProjectForm({ name: "", description: "" }); setProjectDrawer(true); }}
            className="btn-ghost flex items-center gap-2"
          >
            <FolderOpen className="w-4 h-4" /> New Project
          </button>
          <button onClick={() => openAddMonitor(null)} className="btn-primary flex items-center gap-2">
            <Plus className="w-4 h-4" /> Add Monitor
          </button>
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mb-6">
        <StatCard label="Monitors" value={totalMonitors} icon={Activity} tone="neutral" loading={isLoading} />
        <StatCard label="Up" value={upCount} icon={Wifi} tone="success" loading={isLoading} />
        <StatCard label="Down" value={downCount} icon={WifiOff} tone="danger" loading={isLoading} />
        <StatCard label="Cert Warnings" value={certWarn} icon={Lock} tone={certWarn > 0 ? "warning" : "neutral"} loading={isLoading} />
      </div>

      {/* Search bar */}
      {(projects.length > 0 || allMonitors.length > 0) && (
        <div className="relative mb-4">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-dark-500 pointer-events-none" />
          <input
            className="input w-full pl-9 pr-8"
            placeholder="Search monitors by name or URL…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          {search && (
            <button
              onClick={() => setSearch("")}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 text-dark-500 hover:text-dark-200 rounded transition-colors"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      )}

      {/* Content */}
      {isLoading ? (
        <div className="space-y-3">
          {[...Array(2)].map((_, i) => <div key={i} className="h-20 rounded-2xl bg-dark-800/40 animate-pulse" />)}
        </div>
      ) : projects.length === 0 && allMonitors.length === 0 ? (
        <EmptyState
          icon={ShieldCheck}
          title="No monitors yet"
          description="Create a project to group your URLs, or add a standalone monitor."
          action={
            <div className="flex gap-3">
              <button onClick={() => { setEditProject(null); setProjectForm({ name: "", description: "" }); setProjectDrawer(true); }} className="btn-ghost flex items-center gap-2">
                <FolderOpen className="w-4 h-4" /> New Project
              </button>
              <button onClick={() => openAddMonitor(null)} className="btn-primary flex items-center gap-2">
                <Plus className="w-4 h-4" /> Add Monitor
              </button>
            </div>
          }
        />
      ) : (
        <div className="space-y-3">
          {search.trim() && filteredProjects.length === 0 && ungrouped.length === 0 && (
            <p className="text-center text-dark-500 text-sm py-10">No monitors match "{search}"</p>
          )}
          {/* Projects */}
          {filteredProjects.map((p) => (
            <ProjectCard
              key={p.id}
              project={p}
              onAddMonitor={openAddMonitor}
              onDeleteProject={(id) => deleteProject.mutate(id)}
              onRenameProject={openEditProject}
              onDeleteMonitor={(id) => deleteMonitor.mutate(id)}
              onToggleMonitor={(m) => toggleMonitor.mutate({ id: m.id, enabled: !m.enabled })}
              onCheckMonitor={(id) => { setCheckingId(id); checkMonitor.mutate(id); }}
              checkingId={checkingId}
            />
          ))}

          {/* Ungrouped */}
          {ungrouped.length > 0 && (
            <div className="rounded-2xl border border-dark-700/40 bg-dark-800/30 overflow-hidden">
              <div className="flex items-center gap-2 px-4 py-3 border-b border-dark-700/30">
                <MoreHorizontal className="w-4 h-4 text-dark-500" />
                <span className="text-sm font-medium text-dark-400">Ungrouped</span>
                <span className="text-xs text-dark-600">{ungrouped.length}</span>
              </div>
              <div className="px-4 pb-3 pt-3 space-y-1.5">
                {ungrouped.map((m) => (
                  <MonitorRow
                    key={m.id}
                    monitor={m}
                    onDelete={(id) => deleteMonitor.mutate(id)}
                    onToggle={(mon) => toggleMonitor.mutate({ id: mon.id, enabled: !mon.enabled })}
                    onCheck={(id) => { setCheckingId(id); checkMonitor.mutate(id); }}
                    checking={checkingId === m.id}
                  />
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Add Monitor Drawer */}
      <AddMonitorDrawer
        open={monitorDrawer}
        onClose={() => setMonitorDrawer(false)}
        projects={projects}
        defaultProjectId={addToProjectId}
        onSubmit={(data) => createMonitor.mutate(data)}
        pending={createMonitor.isPending}
      />

      {/* Project Drawer (create / edit) */}
      <Drawer
        open={projectDrawer}
        onClose={() => { setProjectDrawer(false); setEditProject(null); }}
        title={editProject ? "Rename Project" : "New Project"}
        width="sm"
        footer={
          <div className="flex gap-3">
            <button onClick={() => { setProjectDrawer(false); setEditProject(null); }} className="btn-ghost flex-1">Cancel</button>
            <button
              onClick={handleProjectSubmit}
              disabled={createProject.isPending || updateProject.isPending}
              className="btn-primary flex-1 flex items-center justify-center gap-2"
            >
              {(createProject.isPending || updateProject.isPending) && <Loader2 className="w-4 h-4 animate-spin" />}
              {editProject ? "Save" : "Create"}
            </button>
          </div>
        }
      >
        <div className="space-y-4">
          <FormField label="Project Name" required>
            <input className="input w-full" placeholder="My SaaS App"
              value={projectForm.name} onChange={(e) => setProjectForm((f) => ({ ...f, name: e.target.value }))} />
          </FormField>
          <FormField label="Description" hint="Optional — shown under the project name">
            <input className="input w-full" placeholder="Production endpoints"
              value={projectForm.description} onChange={(e) => setProjectForm((f) => ({ ...f, description: e.target.value }))} />
          </FormField>
        </div>
      </Drawer>
    </PageLayout>
  );
}
