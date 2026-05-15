"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { logsApi } from "@/lib/api";
import { useAuthStore } from "@/stores/auth";
import Sidebar from "@/components/Sidebar";
import ReactMarkdown from "react-markdown";
import { Upload, Search, FileText, Sparkles, Loader2 } from "lucide-react";
import toast from "react-hot-toast";

export default function LogsPage() {
  const router = useRouter();
  const { fetchUser, user } = useAuthStore();
  const queryClient = useQueryClient();
  const [logText, setLogText] = useState("");
  const [selectedLog, setSelectedLog] = useState<any>(null);
  const [limit, setLimit] = useState(50);

  useEffect(() => {
    if (!localStorage.getItem("token")) { router.push("/login"); return; }
    fetchUser();
  }, [fetchUser, router]);

  const { data: logs, isLoading } = useQuery({
    queryKey: ["logs", limit],
    queryFn: () => logsApi.list({ limit }).then((r) => r.data),
    enabled: !!user,
  });

  const uploadMutation = useMutation({
    mutationFn: (rawLog: string) => logsApi.upload({ raw_log: rawLog }),
    onSuccess: () => { toast.success("Log uploaded"); setLogText(""); queryClient.invalidateQueries({ queryKey: ["logs"] }); },
    onError: () => toast.error("Upload failed"),
  });

  const analyzeMutation = useMutation({
    mutationFn: (logId: number) => logsApi.analyze(logId),
    onSuccess: (res) => { setSelectedLog(res.data); queryClient.invalidateQueries({ queryKey: ["logs"] }); toast.success("Analysis complete"); },
    onError: () => toast.error("Analysis failed"),
  });

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try { await logsApi.uploadFile(file); toast.success("File uploaded"); queryClient.invalidateQueries({ queryKey: ["logs"] }); }
    catch { toast.error("File upload failed"); }
  };

  return (
    <div className="flex">
      <Sidebar />
      <main className="ml-64 flex-1 p-8 min-h-screen">
        <div className="page-header">
          <h1 className="page-title">Log Analyzer</h1>
          <p className="page-subtitle">Upload and analyze logs with AI-powered insights</p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="space-y-6">
            <div className="card">
              <h2 className="section-title mb-4"><Upload className="w-5 h-5 text-primary-400" /> Upload Logs</h2>
              <textarea className="input h-44 resize-none font-mono text-xs leading-relaxed" placeholder="Paste your logs here..." value={logText} onChange={(e) => setLogText(e.target.value)} />
              <div className="flex gap-3 mt-4">
                <button onClick={() => uploadMutation.mutate(logText)} disabled={!logText.trim() || uploadMutation.isPending} className="btn-primary flex items-center gap-2 text-sm">
                  {uploadMutation.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
                  {uploadMutation.isPending ? "Uploading..." : "Upload"}
                </button>
                <label className="btn-secondary flex items-center gap-2 text-sm cursor-pointer">
                  <FileText className="w-4 h-4" /> Upload File
                  <input type="file" className="hidden" onChange={handleFileUpload} accept=".log,.txt,.json" />
                </label>
              </div>
            </div>

            <div className="card">
              <h2 className="section-title mb-4"><Search className="w-5 h-5 text-primary-400" /> Log Entries</h2>
              {isLoading ? <div className="text-center py-8 text-dark-400 text-sm">Loading...</div>
              : !logs?.length ? <div className="empty-state !py-8"><FileText className="empty-icon !w-10 !h-10" /><p className="empty-text">No logs uploaded yet</p></div>
              : (
                <div className="space-y-1.5 max-h-[400px] overflow-y-auto pr-1">
                  {logs.map((log: any) => (
                    <div key={log.id} onClick={() => setSelectedLog(log)}
                      className={`p-3 rounded-xl cursor-pointer transition-all duration-150 ${
                        selectedLog?.id === log.id ? "bg-primary-600/10 border border-primary-500/30 shadow-sm" : "bg-dark-900/50 hover:bg-dark-900/80 border border-transparent"
                      }`}>
                      <div className="flex items-center justify-between mb-1">
                        <span className="text-xs font-medium text-dark-400">{log.filename || `Log #${log.id}`}</span>
                        <span className={`badge ${log.ai_analysis ? "badge-green" : "badge-gray"}`}>
                          {log.ai_analysis ? "Analyzed" : "Pending"}
                        </span>
                      </div>
                      <p className="text-xs text-dark-300 truncate font-mono">{log.raw_log.substring(0, 120)}</p>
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
                </div>
              )}
            </div>
          </div>

          <div className="card lg:sticky lg:top-8 self-start">
            <h2 className="section-title mb-4"><Sparkles className="w-5 h-5 text-amber-400" /> AI Analysis</h2>
            {selectedLog ? (
              <div>
                <div className="bg-dark-950/50 border border-dark-700/30 rounded-xl p-4 mb-5 max-h-44 overflow-y-auto">
                  <p className="text-[10px] uppercase tracking-wider text-dark-500 font-medium mb-2">Raw Log</p>
                  <pre className="text-xs text-dark-300 font-mono whitespace-pre-wrap leading-relaxed">{selectedLog.raw_log}</pre>
                </div>
                {selectedLog.ai_analysis ? (
                  <div className="prose-chat"><ReactMarkdown>{selectedLog.ai_analysis}</ReactMarkdown></div>
                ) : (
                  <div className="text-center py-10">
                    <p className="text-dark-400 text-sm mb-4">No analysis yet for this log.</p>
                    <button onClick={() => analyzeMutation.mutate(selectedLog.id)} disabled={analyzeMutation.isPending} className="btn-primary flex items-center gap-2 mx-auto">
                      {analyzeMutation.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                      {analyzeMutation.isPending ? "Analyzing..." : "Analyze with AI"}
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <div className="empty-state"><FileText className="empty-icon" /><p className="empty-text">Select a log entry to view or analyze</p></div>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
