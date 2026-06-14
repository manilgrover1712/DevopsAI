"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { PageLayout } from "@/components/PageLayout";
import { SectionCard } from "@/components/ui/SectionCard";
import { FormField } from "@/components/ui/FormField";
import { Drawer } from "@/components/ui/Drawer";
import { useAuthStore } from "@/stores/auth";
import { useThemeStore } from "@/stores/theme";
import { useDashboardLayoutStore, type DashboardCard, type DashboardCardId } from "@/stores/ui";
import { healthApi, aiConfigApi, authApi } from "@/lib/api";
import type { LucideIcon } from "lucide-react";
import {
  User, Shield, Palette, Brain, Activity,
  Sun, Moon, Database, Server, Globe, Key,
  AlertTriangle, Loader2, Trash2, TestTube2,
  Sparkles, RefreshCw, LogOut, CheckCircle2,
  LayoutGrid, GripVertical, Eye, EyeOff, RotateCcw,
  Box, FileText, DollarSign,
} from "lucide-react";
import {
  DndContext,
  closestCenter,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  verticalListSortingStrategy,
  useSortable,
  arrayMove,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import toast from "react-hot-toast";

// ── Dashboard card metadata ──────────────────────────────────────────────────
const CARD_META: Record<DashboardCardId, { label: string; icon: LucideIcon; color: string }> = {
  incidents:  { label: "Incidents",  icon: AlertTriangle, color: "text-warning"  },
  kubernetes: { label: "Kubernetes", icon: Box,           color: "text-info"     },
  logs:       { label: "Logs",       icon: FileText,      color: "text-cpurple"  },
  cost:       { label: "Cost",       icon: DollarSign,    color: "text-success"  },
};

function SortableCardRow({ card }: { card: DashboardCard }) {
  const toggleVisibility = useDashboardLayoutStore((s) => s.toggleVisibility);
  const meta = CARD_META[card.id];
  const Icon = meta.icon;

  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: card.id });

  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={`flex items-center gap-3 px-4 py-3 rounded-xl border transition-all ${
        isDragging
          ? "border-primary-500/50 bg-dark-800/80 shadow-lg relative z-10"
          : "border-dark-700/40 bg-dark-900/40"
      }`}
    >
      <button
        {...attributes}
        {...listeners}
        className="text-dark-500 hover:text-dark-300 cursor-grab active:cursor-grabbing touch-none p-0.5"
        aria-label="Drag to reorder"
      >
        <GripVertical className="w-4 h-4" />
      </button>
      <div className="w-7 h-7 rounded-lg bg-dark-900/80 border border-dark-700/40 flex items-center justify-center flex-shrink-0">
        <Icon className={`w-3.5 h-3.5 ${meta.color}`} />
      </div>
      <span className={`text-sm font-medium flex-1 ${card.visible ? "text-dark-100" : "text-dark-500 line-through"}`}>
        {meta.label}
      </span>
      <button
        onClick={() => toggleVisibility(card.id)}
        className={`p-1.5 rounded-lg transition-colors ${
          card.visible
            ? "text-dark-300 hover:text-dark-100 hover:bg-dark-800/50"
            : "text-dark-600 hover:text-dark-400 hover:bg-dark-800/50"
        }`}
        aria-label={card.visible ? "Hide card" : "Show card"}
      >
        {card.visible ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
      </button>
    </div>
  );
}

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
type Tab = "profile" | "security" | "appearance" | "ai-model" | "system" | "dashboard";

const TABS: Array<{ id: Tab; label: string; icon: LucideIcon }> = [
  { id: "profile",    label: "Profile",    icon: User },
  { id: "security",   label: "Security",   icon: Shield },
  { id: "appearance", label: "Appearance", icon: Palette },
  { id: "ai-model",   label: "AI Model",   icon: Brain },
  { id: "dashboard",  label: "Dashboard",  icon: LayoutGrid },
  { id: "system",     label: "System",     icon: Activity },
];

const PROVIDERS: Array<{
  id: Provider;
  label: string;
  description: string;
  needsKey: boolean;
  needsUrl: boolean;
  placeholder: string;
}> = [
  { id: "openai",            label: "OpenAI",               description: "GPT-4o, GPT-3.5-turbo, etc.",        needsKey: true,  needsUrl: false, placeholder: "gpt-4o" },
  { id: "anthropic",         label: "Anthropic",            description: "Claude 3.5 Sonnet, Haiku, etc.",      needsKey: true,  needsUrl: false, placeholder: "claude-3-5-sonnet-20241022" },
  { id: "ollama",            label: "Ollama",               description: "Custom local/remote Ollama",          needsKey: false, needsUrl: true,  placeholder: "phi3:mini" },
  { id: "openai_compatible", label: "Custom (OpenAI-compat.)", description: "Groq, Together AI, LM Studio…", needsKey: true,  needsUrl: true,  placeholder: "mixtral-8x7b-32768" },
];

export default function SettingsPage() {
  const router = useRouter();
  const { fetchUser, user, logout } = useAuthStore();
  const { theme, toggleTheme } = useThemeStore();
  const queryClient = useQueryClient();

  const { cards: dashCards, reorder: reorderDash, reset: resetDash } = useDashboardLayoutStore();
  const sensors = useSensors(useSensor(PointerSensor));

  const handleDashDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (over && active.id !== over.id) {
      const oldIdx = dashCards.findIndex((c) => c.id === active.id);
      const newIdx = dashCards.findIndex((c) => c.id === over.id);
      reorderDash(arrayMove(dashCards, oldIdx, newIdx));
    }
  };

  const [activeTab, setActiveTab] = useState<Tab>("profile");

  // AI config form
  const [showAiForm, setShowAiForm] = useState(false);
  const [aiProvider, setAiProvider] = useState<Provider>("openai");
  const [aiModel, setAiModel] = useState("");
  const [aiBaseUrl, setAiBaseUrl] = useState("");
  const [aiApiKey, setAiApiKey] = useState("");
  const [testResult, setTestResult] = useState<{ ok: boolean; latency_ms?: number; error?: string } | null>(null);

  // Password form
  const [currentPw, setCurrentPw] = useState("");
  const [newPw, setNewPw] = useState("");
  const [confirmPw, setConfirmPw] = useState("");
  const [pwError, setPwError] = useState("");

  // System health timing
  const [healthFetchedAt, setHealthFetchedAt] = useState<Date | null>(null);
  const [secondsAgo, setSecondsAgo] = useState<number | null>(null);

  useEffect(() => {
    if (!localStorage.getItem("token")) { router.push("/login"); return; }
    fetchUser();
  }, [fetchUser, router]);

  const { data: health, isLoading: loadingHealth, refetch: refetchHealth } = useQuery({
    queryKey: ["health"],
    queryFn: () =>
      healthApi.get().then((r) => {
        setHealthFetchedAt(new Date());
        return r.data;
      }),
    enabled: !!user,
    refetchInterval: 30000,
  });

  useEffect(() => {
    if (!healthFetchedAt) return;
    const tick = () => setSecondsAgo(Math.round((Date.now() - healthFetchedAt.getTime()) / 1000));
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [healthFetchedAt]);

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
        (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail ?? "Connection failed";
      setTestResult({ ok: false, error: detail });
    },
  });

  const changePassword = useMutation({
    mutationFn: () =>
      authApi.changePassword({ current_password: currentPw, new_password: newPw }),
    onSuccess: () => {
      toast.success("Password updated");
      setCurrentPw(""); setNewPw(""); setConfirmPw(""); setPwError("");
    },
    onError: (err: unknown) => {
      const detail =
        (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail ??
        "Failed to update password";
      toast.error(detail);
    },
  });

  const handleChangePassword = () => {
    if (newPw.length < 8) { setPwError("New password must be at least 8 characters"); return; }
    if (newPw !== confirmPw) { setPwError("Passwords do not match"); return; }
    setPwError("");
    changePassword.mutate();
  };

  // ── Tab renderers ──────────────────────────────────────────────────────────

  const renderProfile = () => (
    <SectionCard icon={User} title="Profile" description="Your account information">
      <dl className="space-y-2">
        {[
          { label: "Username",  value: user?.username },
          { label: "Email",     value: user?.email },
          { label: "Full Name", value: user?.full_name || "—" },
        ].map(({ label, value }) => (
          <div
            key={label}
            className="flex items-center justify-between px-4 py-3 rounded-xl bg-dark-900/40 border border-dark-700/40"
          >
            <dt className="text-xs uppercase tracking-wider text-dark-500 font-medium">{label}</dt>
            <dd className="text-sm text-dark-100">{value || "—"}</dd>
          </div>
        ))}
        <div className="flex items-center justify-between px-4 py-3 rounded-xl bg-dark-900/40 border border-dark-700/40">
          <dt className="text-xs uppercase tracking-wider text-dark-500 font-medium">Role</dt>
          <dd>
            <span className={`badge ${user?.role === "admin" ? "badge-purple" : ""}`}>
              {user?.role?.replace("_", " ") || "—"}
            </span>
          </dd>
        </div>
      </dl>
      <div className="mt-6 pt-5 border-t border-dark-700/50 flex justify-end">
        <button
          onClick={() => { logout(); router.push("/login"); }}
          className="btn-danger text-sm flex items-center gap-2"
        >
          <LogOut className="w-4 h-4" /> Sign out
        </button>
      </div>
    </SectionCard>
  );

  const renderSecurity = () => (
    <SectionCard icon={Shield} title="Change Password" description="Update your login credentials">
      <div className="space-y-4">
        <FormField label="Current Password" required>
          <input
            className="input w-full"
            type="password"
            placeholder="••••••••"
            value={currentPw}
            onChange={(e) => setCurrentPw(e.target.value)}
            autoComplete="current-password"
          />
        </FormField>
        <FormField label="New Password" required hint="Minimum 8 characters">
          <input
            className="input w-full"
            type="password"
            placeholder="••••••••"
            value={newPw}
            onChange={(e) => setNewPw(e.target.value)}
            autoComplete="new-password"
          />
        </FormField>
        <FormField label="Confirm New Password" required error={pwError || undefined}>
          <input
            className="input w-full"
            type="password"
            placeholder="••••••••"
            value={confirmPw}
            onChange={(e) => setConfirmPw(e.target.value)}
            autoComplete="new-password"
          />
        </FormField>
        <div className="pt-1 flex justify-end">
          <button
            className="btn-primary flex items-center gap-2"
            onClick={handleChangePassword}
            disabled={changePassword.isPending || !currentPw || !newPw || !confirmPw}
          >
            {changePassword.isPending && <Loader2 className="w-4 h-4 animate-spin" />}
            Update Password
          </button>
        </div>
      </div>
    </SectionCard>
  );

  const renderAppearance = () => (
    <SectionCard icon={Palette} title="Theme" description="Choose your preferred color scheme">
      <div className="grid grid-cols-2 gap-3">
        {/* Light */}
        <button
          onClick={() => theme !== "light" && toggleTheme()}
          className={`relative rounded-xl border-2 overflow-hidden text-left transition-all ${
            theme === "light"
              ? "border-primary-500 ring-1 ring-primary-500/30"
              : "border-dark-700/40 hover:border-dark-600"
          }`}
        >
          <div className="h-20 bg-gradient-to-br from-slate-100 to-slate-200 flex items-center justify-center">
            <Sun className="w-7 h-7 text-amber-500" />
          </div>
          <div className="px-3 py-2.5 bg-dark-900/60">
            <p className="text-sm font-medium text-dark-100">Light</p>
            <p className="text-xs text-dark-500">Clean, bright interface</p>
          </div>
          {theme === "light" && (
            <div className="absolute top-2 right-2 w-5 h-5 rounded-full bg-primary-500 flex items-center justify-center">
              <CheckCircle2 className="w-3.5 h-3.5 text-white" />
            </div>
          )}
        </button>

        {/* Dark */}
        <button
          onClick={() => theme !== "dark" && toggleTheme()}
          className={`relative rounded-xl border-2 overflow-hidden text-left transition-all ${
            theme === "dark"
              ? "border-primary-500 ring-1 ring-primary-500/30"
              : "border-dark-700/40 hover:border-dark-600"
          }`}
        >
          <div className="h-20 bg-gradient-to-br from-dark-900 to-dark-950 flex items-center justify-center">
            <Moon className="w-7 h-7 text-indigo-400" />
          </div>
          <div className="px-3 py-2.5 bg-dark-900/60">
            <p className="text-sm font-medium text-dark-100">Dark</p>
            <p className="text-xs text-dark-500">Easy on the eyes</p>
          </div>
          {theme === "dark" && (
            <div className="absolute top-2 right-2 w-5 h-5 rounded-full bg-primary-500 flex items-center justify-center">
              <CheckCircle2 className="w-3.5 h-3.5 text-white" />
            </div>
          )}
        </button>
      </div>
    </SectionCard>
  );

  const renderAiModel = () => (
    <>
      <SectionCard
        icon={Sparkles}
        title="AI Model"
        description="Configure which AI powers your chat and analysis"
      >
        {aiConfig ? (
          <div className="space-y-4">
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
                <div className={`text-xs rounded-lg px-3 py-2 ${
                  testResult.ok
                    ? "bg-success/10 text-success border border-success/20"
                    : "bg-danger/10 text-danger border border-danger/20"
                }`}>
                  {testResult.ok ? `✓ Connected · ${testResult.latency_ms}ms` : `✗ ${testResult.error}`}
                </div>
              )}
            </div>
            <div className="flex gap-2">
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
                {testAiConfig.isPending
                  ? <Loader2 className="w-3 h-3 animate-spin" />
                  : <TestTube2 className="w-3 h-3" />}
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
          <div className="rounded-xl bg-danger/5 border border-danger/20 p-4">
            <div className="flex items-start gap-3">
              <AlertTriangle className="w-4 h-4 text-danger mt-0.5 shrink-0" />
              <p className="text-sm text-danger">Could not load AI config — please refresh</p>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="rounded-xl bg-warning/5 border border-warning/20 p-4">
              <div className="flex items-start gap-3">
                <AlertTriangle className="w-4 h-4 text-warning mt-0.5 shrink-0" />
                <div>
                  <p className="text-sm font-medium text-warning">Using shared Ollama model</p>
                  <p className="text-xs text-dark-400 mt-1">
                    The default model (phi3:mini) is local and may be slow. Connect your own API key for faster, more capable responses.
                  </p>
                </div>
              </div>
            </div>
            <button className="btn-primary w-full" onClick={() => setShowAiForm(true)}>
              Connect AI Model
            </button>
          </div>
        )}
      </SectionCard>

      <Drawer
        open={showAiForm}
        onClose={() => { setShowAiForm(false); setTestResult(null); }}
        title="Configure AI Model"
        subtitle="Choose a provider and enter credentials"
        width="md"
        footer={
          <>
            <button
              className="btn-secondary"
              onClick={() => { setShowAiForm(false); setTestResult(null); }}
            >
              Cancel
            </button>
            <button
              className="btn-primary flex items-center gap-2"
              onClick={() => saveAiConfig.mutate()}
              disabled={saveAiConfig.isPending || !aiModel.trim()}
            >
              {saveAiConfig.isPending && <Loader2 className="w-4 h-4 animate-spin" />}
              Save
            </button>
          </>
        }
      >
        <div className="space-y-5">
          <div>
            <p className="text-xs font-medium text-dark-300 mb-2">Provider</p>
            <div className="grid grid-cols-2 gap-2">
              {PROVIDERS.map((p) => (
                <button
                  key={p.id}
                  onClick={() => { setAiProvider(p.id); setAiModel(""); setAiBaseUrl(""); setAiApiKey(""); }}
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

          <FormField label="Model Name" required>
            <input
              className="input w-full"
              placeholder={PROVIDERS.find((p) => p.id === aiProvider)?.placeholder ?? "model-name"}
              value={aiModel}
              onChange={(e) => setAiModel(e.target.value)}
            />
          </FormField>

          {PROVIDERS.find((p) => p.id === aiProvider)?.needsUrl && (
            <FormField
              label="Base URL"
              hint={aiProvider === "ollama" ? "e.g. http://localhost:11434" : "e.g. https://api.groq.com/openai/v1"}
            >
              <input
                className="input w-full"
                placeholder={aiProvider === "ollama" ? "http://localhost:11434" : "https://api.groq.com/openai/v1"}
                value={aiBaseUrl}
                onChange={(e) => setAiBaseUrl(e.target.value)}
              />
            </FormField>
          )}

          {PROVIDERS.find((p) => p.id === aiProvider)?.needsKey && (
            <FormField label="API Key">
              <input
                className="input w-full"
                type="password"
                placeholder={aiConfig?.has_api_key ? "Leave blank to keep existing key" : "sk-..."}
                value={aiApiKey}
                onChange={(e) => setAiApiKey(e.target.value)}
              />
            </FormField>
          )}
        </div>
      </Drawer>
    </>
  );

  const renderDashboard = () => (
    <SectionCard
      icon={LayoutGrid}
      title="Dashboard Layout"
      description="Drag cards to reorder or toggle their visibility on the main dashboard"
    >
      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDashDragEnd}>
        <SortableContext items={dashCards.map((c) => c.id)} strategy={verticalListSortingStrategy}>
          <div className="space-y-2">
            {dashCards.map((card) => (
              <SortableCardRow key={card.id} card={card} />
            ))}
          </div>
        </SortableContext>
      </DndContext>
      <div className="mt-4 pt-4 border-t border-dark-700/50 flex items-center justify-between">
        <p className="text-xs text-dark-500">Changes save automatically</p>
        <button
          onClick={resetDash}
          className="btn-secondary text-xs py-1.5 px-3 flex items-center gap-1.5"
        >
          <RotateCcw className="w-3 h-3" />Reset to default
        </button>
      </div>
    </SectionCard>
  );

  const renderSystem = () => (
    <SectionCard
      icon={Activity}
      title="Service Health"
      description="Real-time status of all platform services"
      action={
        <button
          className="btn-secondary text-xs py-1.5 px-3 flex items-center gap-1.5"
          onClick={() => refetchHealth()}
          disabled={loadingHealth}
        >
          <RefreshCw className={`w-3 h-3 ${loadingHealth ? "animate-spin" : ""}`} />
          Refresh
        </button>
      }
    >
      {loadingHealth ? (
        <div className="space-y-2">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-14 rounded-xl bg-dark-800/50 border border-dark-700/40 animate-pulse" />
          ))}
        </div>
      ) : (
        <div className="space-y-2">
          {([
            { icon: Database, label: "Database",  ok: health?.checks?.db?.ok,    error: health?.checks?.db?.error,    optional: false },
            { icon: Server,   label: "Redis",     ok: health?.checks?.redis?.ok, error: health?.checks?.redis?.error, optional: false },
            { icon: Brain,    label: "Ollama AI", ok: health?.checks?.ollama?.ok, error: undefined,                   optional: true  },
          ] as const).map(({ icon: Icon, label, ok, error, optional }) => (
            <div
              key={label}
              className="flex items-center justify-between px-4 py-3.5 rounded-xl bg-dark-900/40 border border-dark-700/40"
            >
              <div className="flex items-center gap-3">
                <Icon className="w-4 h-4 text-dark-500" />
                <div>
                  <p className="text-sm text-dark-200">{label}</p>
                  {error && <p className="text-xs text-danger mt-0.5">{String(error)}</p>}
                </div>
              </div>
              <span className={`badge ${ok ? "badge-green" : optional ? "badge-yellow" : "badge-red"}`}>
                {ok ? "Healthy" : optional ? "Unavailable" : "Down"}
              </span>
            </div>
          ))}
        </div>
      )}
      {secondsAgo !== null && (
        <p className="text-xs text-dark-600 mt-3 text-right">
          Last checked {secondsAgo === 0 ? "just now" : `${secondsAgo}s ago`}
        </p>
      )}
    </SectionCard>
  );

  const renderTab = () => {
    switch (activeTab) {
      case "profile":    return renderProfile();
      case "security":   return renderSecurity();
      case "appearance": return renderAppearance();
      case "ai-model":   return renderAiModel();
      case "dashboard":  return renderDashboard();
      case "system":     return renderSystem();
    }
  };

  return (
    <PageLayout>
      <div className="page-header">
        <h1 className="page-title">Settings</h1>
        <p className="page-subtitle">Manage your account, appearance, and platform configuration</p>
      </div>

      <div className="flex flex-col lg:flex-row gap-6 items-start">
        {/* Left tab nav */}
        <nav className="lg:w-48 flex-shrink-0 lg:sticky lg:top-6">
          <div className="flex lg:flex-col gap-1 overflow-x-auto pb-1 lg:pb-0 lg:bg-dark-900/30 lg:border lg:border-dark-700/40 lg:rounded-xl lg:p-1.5">
            {TABS.map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                onClick={() => setActiveTab(id)}
                className={`flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm whitespace-nowrap w-full text-left transition-colors ${
                  activeTab === id
                    ? "bg-dark-700/60 text-dark-100 font-medium"
                    : "text-dark-400 hover:text-dark-200 hover:bg-dark-800/50"
                }`}
              >
                <Icon
                  className={`w-4 h-4 flex-shrink-0 ${
                    activeTab === id ? "text-primary-400" : "text-dark-500"
                  }`}
                />
                {label}
              </button>
            ))}
          </div>
        </nav>

        {/* Tab content */}
        <div className="flex-1 min-w-0">
          {renderTab()}
        </div>
      </div>
    </PageLayout>
  );
}
