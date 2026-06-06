"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import Sidebar from "@/components/Sidebar";
import { useAuthStore } from "@/stores/auth";
import { useThemeStore } from "@/stores/theme";
import { healthApi, aiConfigApi } from "@/lib/api";
import {
  Moon, Sun, Settings2, User, Activity, Database, Brain, Server,
  Sparkles, Key, Globe, AlertTriangle, Loader2, Trash2, TestTube2,
} from "lucide-react";
import toast from "react-hot-toast";

interface AiConfig {
  id: number;
  provider: string;
  model_name: string;
  base_url?: string;
  has_api_key: boolean;
  is_active: boolean;
  created_at: string;
}

type Provider = "ollama" | "openai" | "anthropic" | "openai_compatible";

const PROVIDERS: Array<{
  id: Provider;
  label: string;
  description: string;
  needsKey: boolean;
  needsUrl: boolean;
  placeholder: string;
}> = [
  { id: "openai", label: "OpenAI", description: "GPT-4o, GPT-3.5-turbo, etc.", needsKey: true, needsUrl: false, placeholder: "gpt-4o" },
  { id: "anthropic", label: "Anthropic", description: "Claude 3.5 Sonnet, Haiku, etc.", needsKey: true, needsUrl: false, placeholder: "claude-3-5-sonnet-20241022" },
  { id: "ollama", label: "Ollama", description: "Custom local/remote Ollama", needsKey: false, needsUrl: true, placeholder: "phi3:mini" },
  { id: "openai_compatible", label: "Custom (OpenAI-compatible)", description: "Groq, Together AI, LM Studio, etc.", needsKey: true, needsUrl: true, placeholder: "mixtral-8x7b-32768" },
];

export default function SettingsPage() {
  const router = useRouter();
  const { fetchUser, user, logout } = useAuthStore();
  const { theme, toggleTheme } = useThemeStore();
  const queryClient = useQueryClient();

  // AI config form state
  const [showAiForm, setShowAiForm] = useState(false);
  const [aiProvider, setAiProvider] = useState<Provider>("openai");
  const [aiModel, setAiModel] = useState("");
  const [aiBaseUrl, setAiBaseUrl] = useState("");
  const [aiApiKey, setAiApiKey] = useState("");
  const [testResult, setTestResult] = useState<{ ok: boolean; latency_ms?: number; error?: string } | null>(null);

  useEffect(() => {
    if (!localStorage.getItem("token")) {
      router.push("/login");
      return;
    }
    fetchUser();
  }, [fetchUser, router]);

  const { data: health, isLoading: loadingHealth } = useQuery({
    queryKey: ["health"],
    queryFn: () => healthApi.get().then((r) => r.data),
    enabled: !!user,
    refetchInterval: 30000,
  });

  const { data: aiConfig, isError: aiError } = useQuery({
    queryKey: ["ai-config"],
    queryFn: () =>
      aiConfigApi.get().then((r) => r.data as AiConfig).catch((e: { response?: { status?: number } }) => {
        if (e?.response?.status === 404) return null;
        throw e;
      }),
    enabled: !!user,
    staleTime: 30_000,
    retry: false,
  });

  const saveAiConfig = useMutation({
    mutationFn: () =>
      aiConfigApi.save({
        provider: aiProvider,
        model_name: aiModel,
        base_url: aiBaseUrl || undefined,
        api_key: aiApiKey || undefined,
      }),
    onSuccess: () => {
      toast.success("AI model saved");
      setShowAiForm(false);
      setAiApiKey("");
      setTestResult(null);
      queryClient.invalidateQueries({ queryKey: ["ai-config"] });
    },
    onError: () => toast.error("Failed to save AI config"),
  });

  const removeAiConfig = useMutation({
    mutationFn: () => aiConfigApi.remove(),
    onSuccess: () => {
      toast.success("Reverted to default AI model");
      queryClient.invalidateQueries({ queryKey: ["ai-config"] });
    },
    onError: () => toast.error("Failed to remove config"),
  });

  const testAiConfig = useMutation({
    mutationFn: () => aiConfigApi.test(),
    onSuccess: (res) => setTestResult({ ok: true, latency_ms: res.data.latency_ms }),
    onError: (err: unknown) => {
      const detail =
        (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail ??
        "Connection failed";
      setTestResult({ ok: false, error: detail });
    },
  });

  const badgeFor = (ok?: boolean) => (ok ? "badge-green" : "badge-red");

  return (
    <div className="flex">
      <Sidebar />
      <main className="ml-64 flex-1 p-8 min-h-screen">
        <div className="page-header flex items-center justify-between">
          <div>
            <h1 className="page-title">Settings</h1>
            <p className="page-subtitle">Theme, account, and preferences</p>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="card">
            <h2 className="section-title mb-4">
              <Settings2 className="w-5 h-5 text-primary-400" /> Preferences
            </h2>

            <div className="flex items-center justify-between p-4 rounded-xl bg-dark-900/40 border border-dark-700/40">
              <div>
                <p className="text-sm font-medium text-dark-100">Theme</p>
                <p className="text-xs text-dark-500 mt-0.5">
                  Switch between light and dark
                </p>
              </div>
              <button onClick={toggleTheme} className="btn-secondary !px-4 !py-2 flex items-center gap-2 text-sm">
                {theme === "light" ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
                {theme === "light" ? "Light" : "Dark"}
              </button>
            </div>

            <div className="mt-6">
              <h3 className="section-title mb-3">
                <Activity className="w-5 h-5 text-emerald-400" /> System health
              </h3>

              {loadingHealth ? (
                <div className="text-sm text-dark-500">Checking...</div>
              ) : (
                <div className="space-y-2">
                  <div className="flex items-center justify-between p-3 rounded-xl bg-dark-900/40 border border-dark-700/40">
                    <div className="flex items-center gap-2">
                      <Database className="w-4 h-4 text-dark-500" />
                      <span className="text-sm text-dark-200">Database</span>
                    </div>
                    <span className={`badge ${badgeFor(health?.checks?.db?.ok)}`}>
                      {health?.checks?.db?.ok ? "OK" : "Down"}
                    </span>
                  </div>
                  <div className="flex items-center justify-between p-3 rounded-xl bg-dark-900/40 border border-dark-700/40">
                    <div className="flex items-center gap-2">
                      <Server className="w-4 h-4 text-dark-500" />
                      <span className="text-sm text-dark-200">Redis</span>
                    </div>
                    <span className={`badge ${badgeFor(health?.checks?.redis?.ok)}`}>
                      {health?.checks?.redis?.ok ? "OK" : "Down"}
                    </span>
                  </div>
                  <div className="flex items-center justify-between p-3 rounded-xl bg-dark-900/40 border border-dark-700/40">
                    <div className="flex items-center gap-2">
                      <Brain className="w-4 h-4 text-dark-500" />
                      <span className="text-sm text-dark-200">Ollama</span>
                    </div>
                    <span className={`badge ${health?.checks?.ollama?.ok ? "badge-green" : "badge-yellow"}`}>
                      {health?.checks?.ollama?.ok ? "OK" : "Unavailable"}
                    </span>
                  </div>
                </div>
              )}
            </div>
          </div>

          <div className="card">
            <h2 className="section-title mb-4">
              <User className="w-5 h-5 text-primary-400" /> Account
            </h2>

            <div className="space-y-3">
              <div className="p-4 rounded-xl bg-dark-900/40 border border-dark-700/40">
                <p className="text-[10px] uppercase tracking-wider text-dark-500 font-medium">Username</p>
                <p className="text-sm text-dark-100 mt-1">{user?.username || "—"}</p>
              </div>
              <div className="p-4 rounded-xl bg-dark-900/40 border border-dark-700/40">
                <p className="text-[10px] uppercase tracking-wider text-dark-500 font-medium">Email</p>
                <p className="text-sm text-dark-100 mt-1">{user?.email || "—"}</p>
              </div>
              <div className="p-4 rounded-xl bg-dark-900/40 border border-dark-700/40">
                <p className="text-[10px] uppercase tracking-wider text-dark-500 font-medium">Role</p>
                <p className="text-sm text-dark-100 mt-1 capitalize">{user?.role?.replace("_", " ") || "—"}</p>
              </div>
            </div>

            <div className="mt-5 pt-5 border-t border-dark-700/50 flex justify-end">
              <button
                onClick={() => {
                  logout();
                  router.push("/login");
                }}
                className="btn-danger text-sm"
              >
                Sign out
              </button>
            </div>
          </div>
        </div>

        {/* AI Model configuration — full width below the two-column grid */}
        <div className="card mt-6">
          <div className="flex items-center justify-between mb-5">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-purple-500/10 border border-purple-500/20 flex items-center justify-center">
                <Sparkles className="w-4 h-4 text-purple-400" />
              </div>
              <div>
                <h2 className="text-sm font-semibold text-dark-100">AI Model</h2>
                <p className="text-xs text-dark-400">Configure which AI powers your chat and analysis</p>
              </div>
            </div>
          </div>

          {/* Current config or default notice */}
          {!showAiForm && (
            <>
              {aiConfig ? (
                <div className="rounded-xl bg-dark-900/50 border border-dark-700/30 p-4 space-y-3">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="badge badge-purple capitalize">{aiConfig.provider.replace("_", " ")}</span>
                    <span className="text-sm font-medium text-dark-100">{aiConfig.model_name}</span>
                  </div>
                  {aiConfig.base_url && (
                    <p className="text-xs text-dark-400 flex items-center gap-1.5">
                      <Globe className="w-3 h-3" />{aiConfig.base_url}
                    </p>
                  )}
                  {aiConfig.has_api_key && (
                    <p className="text-xs text-dark-400 flex items-center gap-1.5">
                      <Key className="w-3 h-3" />API key saved
                    </p>
                  )}
                  {testResult && (
                    <div
                      className={`text-xs rounded-lg px-3 py-2 ${
                        testResult.ok
                          ? "bg-success/10 text-success border border-success/20"
                          : "bg-danger/10 text-danger border border-danger/20"
                      }`}
                    >
                      {testResult.ok
                        ? `✓ Connected · ${testResult.latency_ms}ms`
                        : `✗ ${testResult.error}`}
                    </div>
                  )}
                  <div className="flex gap-2 pt-1">
                    <button
                      className="btn-secondary text-xs py-1.5 px-3"
                      onClick={() => {
                        setAiProvider(aiConfig.provider as Provider);
                        setAiModel(aiConfig.model_name);
                        setAiBaseUrl(aiConfig.base_url || "");
                        setAiApiKey("");
                        setTestResult(null);
                        setShowAiForm(true);
                      }}
                    >
                      Edit
                    </button>
                    <button
                      className="btn-secondary text-xs py-1.5 px-3 flex items-center gap-1.5"
                      onClick={() => { setTestResult(null); testAiConfig.mutate(); }}
                      disabled={testAiConfig.isPending}
                    >
                      {testAiConfig.isPending ? (
                        <Loader2 className="w-3 h-3 animate-spin" />
                      ) : (
                        <TestTube2 className="w-3 h-3" />
                      )}
                      Test
                    </button>
                    <button
                      className="btn-danger text-xs py-1.5 px-3 flex items-center gap-1.5"
                      onClick={() => removeAiConfig.mutate()}
                      disabled={removeAiConfig.isPending}
                    >
                      <Trash2 className="w-3 h-3" />Remove
                    </button>
                  </div>
                </div>
              ) : aiError ? (
                <div className="rounded-xl bg-danger/5 border border-danger/20 p-4 mb-4">
                  <div className="flex items-start gap-3">
                    <AlertTriangle className="w-4 h-4 text-danger mt-0.5 shrink-0" />
                    <p className="text-sm text-danger">Could not load AI config — please refresh</p>
                  </div>
                </div>
              ) : (
                <div className="rounded-xl bg-warning/5 border border-warning/20 p-4 mb-4">
                  <div className="flex items-start gap-3">
                    <AlertTriangle className="w-4 h-4 text-warning mt-0.5 shrink-0" />
                    <div>
                      <p className="text-sm font-medium text-warning">Using shared Ollama model</p>
                      <p className="text-xs text-dark-400 mt-1">
                        The default model (phi3:mini) is local and may be slow to respond. Connect your own
                        API key for faster, more capable responses.
                      </p>
                    </div>
                  </div>
                </div>
              )}
              {!aiConfig && !aiError && (
                <button className="btn-primary w-full mt-2" onClick={() => setShowAiForm(true)}>
                  Connect AI Model
                </button>
              )}
            </>
          )}

          {/* Form */}
          {showAiForm && (
            <div className="space-y-4">
              {/* Provider picker */}
              <div>
                <p className="text-xs font-medium text-dark-300 mb-2">Provider</p>
                <div className="grid grid-cols-2 gap-2">
                  {PROVIDERS.map((p) => (
                    <button
                      key={p.id}
                      onClick={() => {
                        setAiProvider(p.id);
                        setAiModel("");
                        setAiBaseUrl("");
                        setAiApiKey("");
                      }}
                      className={`text-left p-3 rounded-xl border text-xs transition-all ${
                        aiProvider === p.id
                          ? "border-primary-500/50 bg-primary-500/10 text-primary-300"
                          : "border-dark-700/40 bg-dark-900/40 text-dark-400 hover:border-dark-600"
                      }`}
                    >
                      <div className="font-medium text-dark-100">{p.label}</div>
                      <div className="text-dark-500 mt-0.5">{p.description}</div>
                    </button>
                  ))}
                </div>
              </div>

              {/* Model name */}
              <div>
                <label className="text-xs font-medium text-dark-300 block mb-1.5">Model Name</label>
                <input
                  className="input w-full"
                  placeholder={PROVIDERS.find((p) => p.id === aiProvider)?.placeholder ?? "model-name"}
                  value={aiModel}
                  onChange={(e) => setAiModel(e.target.value)}
                />
              </div>

              {/* Base URL — only for ollama and openai_compatible */}
              {PROVIDERS.find((p) => p.id === aiProvider)?.needsUrl && (
                <div>
                  <label className="text-xs font-medium text-dark-300 block mb-1.5">
                    Base URL{" "}
                    {aiProvider === "ollama"
                      ? "(e.g. http://localhost:11434)"
                      : "(e.g. https://api.groq.com/openai/v1)"}
                  </label>
                  <input
                    className="input w-full"
                    placeholder={
                      aiProvider === "ollama"
                        ? "http://localhost:11434"
                        : "https://api.groq.com/openai/v1"
                    }
                    value={aiBaseUrl}
                    onChange={(e) => setAiBaseUrl(e.target.value)}
                  />
                </div>
              )}

              {/* API key — only for providers that need it */}
              {PROVIDERS.find((p) => p.id === aiProvider)?.needsKey && (
                <div>
                  <label className="text-xs font-medium text-dark-300 block mb-1.5">API Key</label>
                  <input
                    className="input w-full"
                    type="password"
                    placeholder={aiConfig?.has_api_key ? "Leave blank to keep existing key" : "sk-..."}
                    value={aiApiKey}
                    onChange={(e) => setAiApiKey(e.target.value)}
                  />
                </div>
              )}

              <div className="flex gap-2 pt-1">
                <button
                  className="btn-primary flex-1 flex items-center justify-center gap-2"
                  onClick={() => saveAiConfig.mutate()}
                  disabled={saveAiConfig.isPending || !aiModel.trim()}
                >
                  {saveAiConfig.isPending && <Loader2 className="w-4 h-4 animate-spin" />}
                  Save
                </button>
                <button
                  className="btn-secondary"
                  onClick={() => { setShowAiForm(false); setTestResult(null); }}
                >
                  Cancel
                </button>
              </div>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
