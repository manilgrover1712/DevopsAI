"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { logsApi, LogEntry, LogStatsResponse } from "@/lib/api";
import { useRequireAuth } from "@/hooks/useRequireAuth";
import { PageLayout } from "@/components/PageLayout";
import { ListRowsSkeleton, StatCardsSkeleton } from "@/components/LoadingSkeleton";
import { EmptyState } from "@/components/EmptyState";
import toast from "react-hot-toast";
import { cn } from "@/lib/utils";
import {
  FileText, Upload, Search, AlertTriangle, CheckCircle,
  Clock, X, Zap, Loader2,
} from "lucide-react";

// ─── Types ────────────────────────────────────────────────────────────────────

type LogSeverity = "debug" | "info" | "warning" | "error" | "critical";
type LogSource = "kubernetes" | "docker" | "cloudwatch" | "application" | "loki" | "elk";
type AnalysisFilter = "all" | "analyzed" | "pending";

// ─── Severity helpers ─────────────────────────────────────────────────────────

const SEV_BAR: Record<string, string> = {
  critical: "bg-red-500",
  error:    "bg-red-400",
  warning:  "bg-yellow-400",
  info:     "bg-blue-400",
  debug:    "bg-gray-500",
};

const SEV_BADGE: Record<string, string> = {
  critical: "text-red-400 bg-red-500/10 border-red-500/20",
  error:    "text-red-300 bg-red-500/10 border-red-500/20",
  warning:  "text-yellow-400 bg-yellow-500/10 border-yellow-500/20",
  info:     "text-blue-400 bg-blue-500/10 border-blue-500/20",
  debug:    "text-gray-400 bg-gray-500/10 border-gray-500/20",
};

function sevBadge(sev: string) {
  return SEV_BADGE[sev.toLowerCase()] ?? SEV_BADGE.debug;
}

function sevBar(sev: string) {
  return SEV_BAR[sev.toLowerCase()] ?? SEV_BAR.debug;
}

// ─── Time helper ──────────────────────────────────────────────────────────────

function timeAgo(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const m = Math.floor(diff / 60000);
  if (m < 1) return "just now";
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  return `${Math.floor(h / 24)}d ago`;
}

// ─── Stat cards ───────────────────────────────────────────────────────────────

function StatCards({ stats, loading }: { stats: LogStatsResponse | null; loading: boolean }) {
  if (loading) {
    // StatCardsSkeleton renders its own grid internally — don't wrap it in another grid
    return <StatCardsSkeleton count={4} />;
  }

  const analyzedPct =
    stats && stats.total > 0
      ? Math.round((stats.analyzed / stats.total) * 100)
      : 0;

  const cards = [
    {
      label: "Total Logs",
      value: stats?.total ?? 0,
      sub: null as string | null,
      icon: FileText,
      color: "text-blue-400",
      iconBg: "bg-blue-500/10",
    },
    {
      label: "Analyzed",
      value: stats?.analyzed ?? 0,
      sub: `(${analyzedPct}%)`,
      icon: CheckCircle,
      color: "text-green-400",
      iconBg: "bg-green-500/10",
    },
    {
      label: "Errors & Criticals",
      value: stats?.errors_and_criticals ?? 0,
      sub: null as string | null,
      icon: AlertTriangle,
      color: (stats?.errors_and_criticals ?? 0) > 0 ? "text-red-400" : "text-gray-400",
      iconBg: (stats?.errors_and_criticals ?? 0) > 0 ? "bg-red-500/10" : "bg-gray-500/10",
    },
    {
      label: "This Week",
      value: stats?.this_week ?? 0,
      sub: null as string | null,
      icon: Clock,
      color: "text-purple-400",
      iconBg: "bg-purple-500/10",
    },
  ];

  return (
    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-6">
      {cards.map((c) => (
        <div
          key={c.label}
          className="rounded-xl bg-dark-900/50 border border-dark-700/30 p-4 flex items-center gap-3"
        >
          <div className={cn("w-10 h-10 rounded-lg flex items-center justify-center flex-shrink-0", c.iconBg)}>
            <c.icon className={cn("w-5 h-5", c.color)} />
          </div>
          <div>
            <p className="text-[10px] uppercase tracking-wider text-dark-500 font-medium">{c.label}</p>
            <p className={cn("text-2xl font-bold mt-0.5 leading-none", c.color)}>{c.value}</p>
            {c.sub && <p className="text-xs text-dark-500 mt-0.5">{c.sub}</p>}
          </div>
        </div>
      ))}
    </div>
  );
}

// ─── Log detail panel ─────────────────────────────────────────────────────────

function LogDetailPanel({
  log,
  onClose,
  onAnalyze,
  isAnalyzing,
}: {
  log: LogEntry;
  onClose: () => void;
  onAnalyze: () => void;
  isAnalyzing: boolean;
}) {
  return (
    <>
      {/* Backdrop */}
      <div className="fixed inset-0 bg-black/50 z-30" onClick={onClose} />

      {/* Panel */}
      <div className="fixed right-0 top-0 h-full w-full md:w-[52%] z-40 bg-dark-900 border-l border-dark-700 flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 p-5 border-b border-dark-700/50 flex-shrink-0">
          <div className="flex-1 min-w-0">
            <h2 className="text-sm font-semibold text-dark-100 leading-snug break-words">
              {log.filename || `Log #${log.id}`}
            </h2>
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
          {/* Metadata strip */}
          <div className="flex items-center gap-2 flex-wrap">
            <span className="border rounded-full px-2 py-0.5 text-xs bg-purple-500/10 text-purple-400 border-purple-500/20">
              {log.source || "application"}
            </span>
            <span className={cn("border rounded-full px-2 py-0.5 text-xs capitalize", sevBadge(log.severity))}>
              {log.severity}
            </span>
            <span className="text-xs text-dark-500">
              {new Date(log.created_at).toLocaleString()}
            </span>
          </div>

          {/* Raw log */}
          <div>
            <p className="text-[10px] uppercase tracking-wider text-dark-500 font-medium mb-2">Raw Log</p>
            <pre className="bg-dark-800 rounded p-4 text-xs font-mono overflow-auto max-h-64 text-gray-300 whitespace-pre-wrap break-words">
              {log.raw_log}
            </pre>
          </div>

          {/* AI Analysis */}
          <div>
            <p className="text-[10px] uppercase tracking-wider text-dark-500 font-medium mb-2 flex items-center gap-1.5">
              <Zap className="w-3.5 h-3.5 text-yellow-400" /> AI Analysis
            </p>
            {log.ai_analysis ? (
              <div className="bg-dark-800/60 border border-dark-700/40 rounded-xl p-4 text-sm text-dark-200 whitespace-pre-wrap leading-relaxed">
                {log.ai_analysis}
              </div>
            ) : (
              <button
                onClick={onAnalyze}
                disabled={isAnalyzing}
                className="w-full flex items-center justify-center gap-2 py-4 rounded-xl border border-dashed border-yellow-500/30 text-yellow-400 hover:border-yellow-500/50 hover:bg-yellow-500/5 transition-all text-sm font-medium"
              >
                {isAnalyzing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Zap className="w-4 h-4" />}
                {isAnalyzing ? "Analyzing…" : "Analyze with AI"}
              </button>
            )}
          </div>
        </div>
      </div>
    </>
  );
}

// ─── Upload Modal ─────────────────────────────────────────────────────────────

type UploadTab = "paste" | "file";

function UploadModal({
  onClose,
  onUploaded,
}: {
  onClose: () => void;
  onUploaded: (log: LogEntry) => void;
}) {
  const queryClient = useQueryClient();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [tab, setTab] = useState<UploadTab>("paste");
  const [logText, setLogText] = useState("");
  const [source, setSource] = useState("application");
  const [severity, setSeverity] = useState("info");
  const [dragOver, setDragOver] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ["logs"] });
    queryClient.invalidateQueries({ queryKey: ["log-stats"] });
  };

  const pasteMutation = useMutation({
    mutationFn: () =>
      logsApi.upload({ raw_log: logText, source, severity }).then((r) => r.data as LogEntry),
    onSuccess: (newLog) => {
      toast.success("Log uploaded successfully");
      invalidate();
      onUploaded(newLog);
    },
    onError: () => toast.error("Upload failed"),
  });

  const fileMutation = useMutation({
    mutationFn: () => {
      if (!selectedFile) throw new Error("No file selected");
      return logsApi.uploadFile(selectedFile).then((r) => r.data as LogEntry);
    },
    onSuccess: (newLog) => {
      toast.success("Log uploaded successfully");
      invalidate();
      onUploaded(newLog);
    },
    onError: () => toast.error("File upload failed"),
  });

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    const f = e.dataTransfer.files[0];
    if (f) setSelectedFile(f);
  };

  const sourceOptions = ["application", "kubernetes", "docker", "cloudwatch", "loki", "elk"];
  const severityOptions = ["info", "debug", "warning", "error", "critical"];

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="card w-full max-w-lg" onClick={(e) => e.stopPropagation()}>
        {/* Modal header */}
        <div className="flex items-center justify-between mb-5">
          <h2 className="section-title"><Upload className="w-4 h-4 text-primary-400" /> Upload Logs</h2>
          <button onClick={onClose} className="text-dark-400 hover:text-dark-100 p-1">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tabs */}
        <div className="flex border-b border-dark-700/50 mb-5 -mx-1">
          {(["paste", "file"] as UploadTab[]).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTab(t)}
              className={cn(
                "px-4 py-2 text-sm font-medium border-b-2 transition-colors",
                tab === t
                  ? "border-primary-500 text-primary-300"
                  : "border-transparent text-dark-500 hover:text-dark-300"
              )}
            >
              {t === "paste" ? "Paste Text" : "Upload File"}
            </button>
          ))}
        </div>

        <div className="space-y-4">
          {tab === "paste" ? (
            <>
              <textarea
                className="input h-40 resize-none font-mono text-xs leading-relaxed"
                placeholder="Paste your log content here..."
                value={logText}
                onChange={(e) => setLogText(e.target.value)}
                autoFocus
              />
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10px] uppercase tracking-wider text-dark-500 font-medium mb-1.5">Source</label>
                  <select
                    className="input capitalize"
                    value={source}
                    onChange={(e) => setSource(e.target.value)}
                  >
                    {sourceOptions.map((s) => (
                      <option key={s} value={s}>{s}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] uppercase tracking-wider text-dark-500 font-medium mb-1.5">Severity</label>
                  <select
                    className="input capitalize"
                    value={severity}
                    onChange={(e) => setSeverity(e.target.value)}
                  >
                    {severityOptions.map((s) => (
                      <option key={s} value={s}>{s}</option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="flex gap-2 pt-1">
                <button
                  onClick={() => pasteMutation.mutate()}
                  disabled={!logText.trim() || pasteMutation.isPending}
                  className="btn-primary flex-1 flex items-center justify-center gap-2"
                >
                  {pasteMutation.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
                  {pasteMutation.isPending ? "Uploading…" : "Upload"}
                </button>
                <button onClick={onClose} className="btn-secondary !px-4">Cancel</button>
              </div>
            </>
          ) : (
            <>
              {/* Drag-and-drop zone */}
              <div
                className={cn(
                  "border-2 border-dashed rounded-lg p-8 text-center cursor-pointer transition-colors",
                  dragOver
                    ? "border-primary-500/60 bg-primary-500/5"
                    : selectedFile
                      ? "border-green-500/40 bg-green-500/5"
                      : "border-dark-600 hover:border-dark-500"
                )}
                onClick={() => fileInputRef.current?.click()}
                onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
                onDragLeave={() => setDragOver(false)}
                onDrop={handleDrop}
              >
                <FileText className={cn("w-8 h-8 mx-auto mb-3", selectedFile ? "text-green-400" : "text-dark-500")} />
                {selectedFile ? (
                  <p className="text-sm text-green-400 font-medium">{selectedFile.name}</p>
                ) : (
                  <>
                    <p className="text-sm text-dark-300 font-medium">Drop a file here or click to browse</p>
                    <p className="text-xs text-dark-500 mt-1">Accepts .log, .txt, .json</p>
                  </>
                )}
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".log,.txt,.json"
                  className="hidden"
                  onChange={(e) => { const f = e.target.files?.[0]; if (f) setSelectedFile(f); }}
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10px] uppercase tracking-wider text-dark-500 font-medium mb-1.5">Source</label>
                  <select
                    className="input capitalize"
                    value={source}
                    onChange={(e) => setSource(e.target.value)}
                  >
                    {sourceOptions.map((s) => (
                      <option key={s} value={s}>{s}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] uppercase tracking-wider text-dark-500 font-medium mb-1.5">Severity</label>
                  <select
                    className="input capitalize"
                    value={severity}
                    onChange={(e) => setSeverity(e.target.value)}
                  >
                    {severityOptions.map((s) => (
                      <option key={s} value={s}>{s}</option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="flex gap-2 pt-1">
                <button
                  onClick={() => fileMutation.mutate()}
                  disabled={!selectedFile || fileMutation.isPending}
                  className="btn-primary flex-1 flex items-center justify-center gap-2"
                >
                  {fileMutation.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
                  {fileMutation.isPending ? "Uploading…" : "Upload File"}
                </button>
                <button onClick={onClose} className="btn-secondary !px-4">Cancel</button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

// ─── Main page ────────────────────────────────────────────────────────────────

export default function LogsPage() {
  const user = useRequireAuth();
  const queryClient = useQueryClient();

  // Filters
  const [search, setSearch] = useState("");
  const [sourceFilter, setSourceFilter] = useState<LogSource | "all">("all");
  const [severityFilter, setSeverityFilter] = useState<LogSeverity | "all">("all");
  const [analysisFilter, setAnalysisFilter] = useState<AnalysisFilter>("all");

  // UI state
  const [selectedLog, setSelectedLog] = useState<LogEntry | null>(null);
  const [showUpload, setShowUpload] = useState(false);

  // Build server-side query params from filters
  const listParams = useMemo(() => ({
    limit: 200,
    ...(sourceFilter !== "all" ? { source: sourceFilter } : {}),
    ...(severityFilter !== "all" ? { severity: severityFilter } : {}),
    ...(analysisFilter === "analyzed" ? { has_analysis: true } : {}),
    ...(analysisFilter === "pending" ? { has_analysis: false } : {}),
  }), [sourceFilter, severityFilter, analysisFilter]);

  const { data: logs, isLoading: logsLoading } = useQuery<LogEntry[]>({
    queryKey: ["logs", listParams],
    queryFn: () => logsApi.list(listParams).then((r) => r.data),
    enabled: !!user,
    staleTime: 30_000,
  });

  const { data: statsData, isLoading: statsLoading } = useQuery<LogStatsResponse>({
    queryKey: ["log-stats"],
    queryFn: () =>
      logsApi.stats().then((r) => r.data as LogStatsResponse).catch(() => ({
        total: 0,
        analyzed: 0,
        errors_and_criticals: 0,
        this_week: 0,
        by_severity: {},
        by_source: {},
      })),
    enabled: !!user,
    staleTime: 60_000,
  });

  // Client-side search filter on top of server-side filters
  const filtered = useMemo(() => {
    if (!search) return logs ?? [];
    const q = search.toLowerCase();
    return (logs ?? []).filter(
      (l) =>
        (l.filename ?? "").toLowerCase().includes(q) ||
        l.raw_log.toLowerCase().includes(q)
    );
  }, [logs, search]);

  // Sync selectedLog when query cache refreshes
  useEffect(() => {
    if (!selectedLog || !logs) return;
    const fresh = logs.find((l) => l.id === selectedLog.id);
    if (fresh) setSelectedLog(fresh);
  }, [logs]); // eslint-disable-line react-hooks/exhaustive-deps

  // Analyze mutation
  const analyzeMutation = useMutation({
    mutationFn: (logId: number) => logsApi.analyze(logId).then((r) => r.data as LogEntry),
    onSuccess: (updated) => {
      toast.success("Analysis complete");
      setSelectedLog(updated);
      queryClient.invalidateQueries({ queryKey: ["logs"] });
      queryClient.invalidateQueries({ queryKey: ["log-stats"] });
    },
    onError: () => toast.error("Analysis failed"),
  });

  const sourcePills: Array<LogSource | "all"> = ["all", "kubernetes", "docker", "cloudwatch", "application", "loki", "elk"];
  const severityPills: Array<LogSeverity | "all"> = ["all", "debug", "info", "warning", "error", "critical"];
  const analysisPills: Array<AnalysisFilter> = ["all", "analyzed", "pending"];

  return (
    <PageLayout>
      {/* Header */}
      <div className="page-header flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="page-title">Log Analyzer</h1>
          <p className="page-subtitle">Upload, search, and analyze logs with AI</p>
        </div>
        <button
          onClick={() => setShowUpload(true)}
          className="btn-primary flex items-center gap-2 text-sm self-start"
        >
          <Upload className="w-4 h-4" /> Upload Logs
        </button>
      </div>

      {/* KPI stats bar */}
      <StatCards stats={statsData ?? null} loading={statsLoading} />

      {/* Filter bar */}
      <div className="space-y-3 mb-5">
        {/* Search + count */}
        <div className="flex items-center gap-3">
          <div className="relative flex-1 min-w-0 max-w-sm">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-dark-500" />
            <input
              type="text"
              className="input !pl-9 !py-2 text-sm"
              placeholder="Search logs…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <span className="ml-auto text-xs text-dark-500 tabular-nums whitespace-nowrap">
            {filtered.length} log{filtered.length !== 1 && "s"}
          </span>
        </div>

        {/* Source pills */}
        <div className="flex items-center gap-1.5 flex-wrap">
          {sourcePills.map((pill) => (
            <button
              key={pill}
              type="button"
              onClick={() => setSourceFilter(pill as LogSource | "all")}
              className={cn(
                "px-3 py-1 rounded-full text-xs font-medium border transition-all capitalize",
                sourceFilter === pill
                  ? "bg-primary-600/20 border-primary-500/40 text-primary-300"
                  : "bg-dark-900/40 border-dark-700/40 text-dark-500 hover:border-dark-600 hover:text-dark-300"
              )}
            >
              {pill === "all" ? "All" : pill}
            </button>
          ))}
        </div>

        {/* Severity + analysis pills */}
        <div className="flex items-center gap-1.5 flex-wrap">
          {severityPills.map((pill) => (
            <button
              key={pill}
              type="button"
              onClick={() => setSeverityFilter(pill as LogSeverity | "all")}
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
          {analysisPills.map((pill) => (
            <button
              key={pill}
              type="button"
              onClick={() => setAnalysisFilter(pill)}
              className={cn(
                "px-3 py-1 rounded-full text-xs font-medium border transition-all capitalize",
                analysisFilter === pill
                  ? "bg-primary-600/20 border-primary-500/40 text-primary-300"
                  : "bg-dark-900/40 border-dark-700/40 text-dark-500 hover:border-dark-600 hover:text-dark-300"
              )}
            >
              {pill === "all" ? "All" : pill}
            </button>
          ))}
          {(search || sourceFilter !== "all" || severityFilter !== "all" || analysisFilter !== "all") && (
            <button
              type="button"
              onClick={() => {
                setSearch("");
                setSourceFilter("all");
                setSeverityFilter("all");
                setAnalysisFilter("all");
              }}
              className="text-xs text-dark-500 hover:text-dark-200 flex items-center gap-1 transition-colors ml-1"
            >
              <X className="w-3 h-3" /> Clear
            </button>
          )}
        </div>
      </div>

      {/* Log list */}
      {logsLoading ? (
        <ListRowsSkeleton rows={5} />
      ) : !filtered.length ? (
        <EmptyState
          icon={FileText}
          title="No logs yet"
          description="Upload a log file or paste text to get started"
          action={
            <button
              onClick={() => setShowUpload(true)}
              className="btn-primary flex items-center gap-2 text-sm"
            >
              <Upload className="w-4 h-4" /> Upload Logs
            </button>
          }
        />
      ) : (
        <div className="space-y-2">
          {filtered.map((log) => {
            const isSelected = selectedLog?.id === log.id;
            return (
              <div
                key={log.id}
                role="button"
                tabIndex={0}
                onClick={() => setSelectedLog(isSelected ? null : log)}
                onKeyDown={(e) =>
                  (e.key === "Enter" || e.key === " ") &&
                  setSelectedLog(isSelected ? null : log)
                }
                className={cn(
                  "relative flex items-start gap-3 p-4 rounded-xl border cursor-pointer transition-all",
                  isSelected
                    ? "bg-dark-800/80 border-primary-500/30 ring-1 ring-primary-500/20"
                    : "bg-dark-900/40 hover:bg-dark-700/50 border-dark-700/20"
                )}
              >
                {/* Left severity bar */}
                <div className={cn("absolute left-0 top-0 bottom-0 w-[3px] rounded-l-xl", sevBar(log.severity))} />

                {/* Icon */}
                <FileText className="w-4 h-4 text-dark-500 flex-shrink-0 mt-0.5 ml-1" />

                {/* Main content */}
                <div className="flex-1 min-w-0">
                  <p className="font-medium text-dark-100 text-sm leading-snug mb-1 break-words">
                    {log.filename || `Log #${log.id}`}
                  </p>
                  <p className="text-xs text-gray-500 font-mono line-clamp-1 break-all">
                    {log.raw_log.substring(0, 150)}
                  </p>
                </div>

                {/* Right side */}
                <div className="flex flex-col items-end gap-1.5 flex-shrink-0 ml-2">
                  <span className="border rounded-full px-2 py-0.5 text-xs bg-purple-500/10 text-purple-400 border-purple-500/20">
                    {log.source || "application"}
                  </span>
                  <span className={cn("border rounded-full px-2 py-0.5 text-xs capitalize", sevBadge(log.severity))}>
                    {log.severity}
                  </span>
                  <span className="text-[11px] text-dark-500">{timeAgo(log.created_at)}</span>
                  {!log.ai_analysis && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedLog(log);
                        analyzeMutation.mutate(log.id);
                      }}
                      disabled={analyzeMutation.isPending && analyzeMutation.variables === log.id}
                      className="flex items-center gap-1 text-[11px] text-yellow-400 hover:text-yellow-300 transition-colors"
                    >
                      {analyzeMutation.isPending && analyzeMutation.variables === log.id
                        ? <Loader2 className="w-3 h-3 animate-spin" />
                        : <Zap className="w-3 h-3" />
                      }
                      Analyze
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Detail slide-in panel */}
      {selectedLog && (
        <LogDetailPanel
          log={selectedLog}
          onClose={() => setSelectedLog(null)}
          onAnalyze={() => analyzeMutation.mutate(selectedLog.id)}
          isAnalyzing={analyzeMutation.isPending}
        />
      )}

      {/* Upload modal */}
      {showUpload && (
        <UploadModal
          onClose={() => setShowUpload(false)}
          onUploaded={(newLog) => {
            setShowUpload(false);
            setSelectedLog(newLog);
          }}
        />
      )}
    </PageLayout>
  );
}
