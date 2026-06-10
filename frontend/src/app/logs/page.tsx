"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { logsApi, LogEntry, LogStatsResponse } from "@/lib/api";
import { useRequireAuth } from "@/hooks/useRequireAuth";
import { PageLayout } from "@/components/PageLayout";
import { ListRowsSkeleton, StatCardsSkeleton } from "@/components/LoadingSkeleton";
import { EmptyState } from "@/components/EmptyState";
import { StatCard } from "@/components/ui/StatCard";
import { FilterPill } from "@/components/ui/FilterPill";
import { Drawer } from "@/components/ui/Drawer";
import { FormField } from "@/components/ui/FormField";
import { severityBadgeClass, severityBarClass } from "@/lib/severity";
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

// ─── Time helper ──────────────────────────────────────────────────────────────

function timeAgo(iso: string | null | undefined): string {
  if (!iso) return "—";
  const diff = Date.now() - new Date(iso).getTime();
  if (isNaN(diff)) return "—";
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

  return (
    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-6">
      <StatCard label="Total Logs" value={stats?.total ?? 0} icon={FileText} tone="info" />
      <StatCard label="Analyzed" value={stats?.analyzed ?? 0} hint={`${analyzedPct}% of all logs`} icon={CheckCircle} tone="success" />
      <StatCard
        label="Errors & Criticals"
        value={stats?.errors_and_criticals ?? 0}
        icon={AlertTriangle}
        tone={(stats?.errors_and_criticals ?? 0) > 0 ? "danger" : "neutral"}
      />
      <StatCard label="This Week" value={stats?.this_week ?? 0} icon={Clock} tone="primary" />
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
    <Drawer
      open
      onClose={onClose}
      width="lg"
      title={log.filename || `Log #${log.id}`}
      subtitle={new Date(log.timestamp).toLocaleString()}
      headerActions={
        <>
          <span className="badge badge-purple">{log.source || "application"}</span>
          <span className={cn(severityBadgeClass(log.severity), "capitalize")}>{log.severity}</span>
        </>
      }
    >
      <div className="space-y-6">
        {/* Raw log */}
        <div>
          <p className="text-[10px] uppercase tracking-wider text-dark-500 font-medium mb-2">Raw Log</p>
          <pre className="bg-dark-900/60 border border-dark-700/40 rounded-xl p-4 text-xs font-mono overflow-auto max-h-72 text-dark-200 whitespace-pre-wrap break-words leading-relaxed">
            {log.raw_log}
          </pre>
        </div>

        {/* AI Analysis */}
        <div>
          <p className="text-[10px] uppercase tracking-wider text-dark-500 font-medium mb-2 flex items-center gap-1.5">
            <Zap className="w-3.5 h-3.5 text-warning" /> AI Analysis
          </p>
          {log.ai_analysis ? (
            <div className="bg-dark-800/60 border border-dark-700/40 rounded-xl p-4 text-sm text-dark-200 whitespace-pre-wrap leading-relaxed">
              {log.ai_analysis}
            </div>
          ) : (
            <button
              onClick={onAnalyze}
              disabled={isAnalyzing}
              className="w-full flex items-center justify-center gap-2 py-4 rounded-xl border border-dashed border-warning/30 text-warning hover:border-warning/50 hover:bg-warning/5 transition-all text-sm font-medium"
            >
              {isAnalyzing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Zap className="w-4 h-4" />}
              {isAnalyzing ? "Analyzing…" : "Analyze with AI"}
            </button>
          )}
        </div>
      </div>
    </Drawer>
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
                <FormField label="Source">
                  <select
                    className="input capitalize"
                    value={source}
                    onChange={(e) => setSource(e.target.value)}
                  >
                    {sourceOptions.map((s) => (
                      <option key={s} value={s}>{s}</option>
                    ))}
                  </select>
                </FormField>
                <FormField label="Severity">
                  <select
                    className="input capitalize"
                    value={severity}
                    onChange={(e) => setSeverity(e.target.value)}
                  >
                    {severityOptions.map((s) => (
                      <option key={s} value={s}>{s}</option>
                    ))}
                  </select>
                </FormField>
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
                <FormField label="Source">
                  <select
                    className="input capitalize"
                    value={source}
                    onChange={(e) => setSource(e.target.value)}
                  >
                    {sourceOptions.map((s) => (
                      <option key={s} value={s}>{s}</option>
                    ))}
                  </select>
                </FormField>
                <FormField label="Severity">
                  <select
                    className="input capitalize"
                    value={severity}
                    onChange={(e) => setSeverity(e.target.value)}
                  >
                    {severityOptions.map((s) => (
                      <option key={s} value={s}>{s}</option>
                    ))}
                  </select>
                </FormField>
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
        <div className="flex items-center gap-2 flex-wrap">
          {sourcePills.map((pill) => (
            <FilterPill
              key={pill}
              label={pill === "all" ? "All" : pill.charAt(0).toUpperCase() + pill.slice(1)}
              active={sourceFilter === pill}
              onClick={() => setSourceFilter(pill as LogSource | "all")}
            />
          ))}
        </div>

        {/* Severity + analysis pills */}
        <div className="flex items-center gap-2 flex-wrap">
          {severityPills.map((pill) => (
            <FilterPill
              key={pill}
              label={pill === "all" ? "All" : pill.charAt(0).toUpperCase() + pill.slice(1)}
              tone={pill === "all" ? undefined : pill}
              active={severityFilter === pill}
              onClick={() => setSeverityFilter(pill as LogSeverity | "all")}
            />
          ))}
          <span className="text-dark-700 mx-1 select-none">|</span>
          {analysisPills.map((pill) => (
            <FilterPill
              key={pill}
              label={pill === "all" ? "All" : pill.charAt(0).toUpperCase() + pill.slice(1)}
              active={analysisFilter === pill}
              onClick={() => setAnalysisFilter(pill)}
            />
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
                <div className={cn("absolute left-0 top-0 bottom-0 w-[3px] rounded-l-xl", severityBarClass(log.severity))} />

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
                  <span className="badge badge-purple">{log.source || "application"}</span>
                  <span className={cn(severityBadgeClass(log.severity), "capitalize")}>{log.severity}</span>
                  <span className="text-[11px] text-dark-500">{timeAgo(log.timestamp)}</span>
                  {!log.ai_analysis && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedLog(log);
                        analyzeMutation.mutate(log.id);
                      }}
                      disabled={analyzeMutation.isPending && analyzeMutation.variables === log.id}
                      className="flex items-center gap-1 text-[11px] text-warning hover:text-warning/80 transition-colors"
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
