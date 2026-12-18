"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuthStore } from "@/stores/auth";
import {
  Bot,
  Eye,
  EyeOff,
  Shield,
  Activity,
  Terminal,
  Cloud,
  BarChart3,
  Lock,
} from "lucide-react";
import toast from "react-hot-toast";

const FEATURES = [
  { icon: Terminal, label: "Infrastructure chat with live Kubernetes context" },
  { icon: Activity, label: "AI-powered log analysis & root cause analysis" },
  { icon: Shield, label: "Incident tracking with auto-detection & alerting" },
  { icon: Cloud, label: "AWS Cost Explorer, IAM analyzer & resource audits" },
  { icon: BarChart3, label: "Real-time dashboards & health monitoring" },
];

const STATS = [
  { value: "99.9%", label: "Uptime SLA" },
  { value: "<2s", label: "AI response" },
  { value: "50+", label: "K8s actions" },
  { value: "24/7", label: "Monitoring" },
];

export default function LoginPage() {
  const router = useRouter();
  const { login } = useAuthStore();
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [form, setForm] = useState({ email: "", password: "" });
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
    // Login page is always dark regardless of app theme preference
    const html = document.documentElement;
    const wasLight = html.classList.contains("theme-light");
    html.classList.remove("theme-light");
    return () => {
      if (wasLight) html.classList.add("theme-light");
    };
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      await login(form.email, form.password);
      router.push("/dashboard");
    } catch (err: unknown) {
      const ax = err as { response?: { data?: { detail?: string } } };
      toast.error(ax.response?.data?.detail || "Invalid credentials. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="min-h-screen flex bg-dark-950"
      style={{ opacity: mounted ? 1 : 0, transition: "opacity 0.4s ease" }}
    >
      {/* ── Left hero panel ─────────────────────────────────────────────── */}
      <div className="hidden lg:flex lg:w-[58%] relative overflow-hidden flex-col">
        {/* Base */}
        <div className="absolute inset-0 bg-dark-950" />

        {/* Grid */}
        <div className="absolute inset-0 login-grid-bg opacity-60" />

        {/* Top vignette */}
        <div className="absolute inset-0 bg-gradient-to-b from-dark-950/80 via-transparent to-dark-950/60" />
        <div className="absolute inset-0 bg-gradient-to-r from-transparent to-dark-950/50" />

        {/* Floating orbs */}
        <div
          className="absolute rounded-full pointer-events-none"
          style={{
            width: 480,
            height: 480,
            top: "5%",
            left: "-8%",
            background:
              "radial-gradient(circle, rgba(99,102,241,0.10) 0%, transparent 68%)",
            animation: "floatOrb 9s ease-in-out infinite",
          }}
        />
        <div
          className="absolute rounded-full pointer-events-none"
          style={{
            width: 340,
            height: 340,
            bottom: "10%",
            right: "5%",
            background:
              "radial-gradient(circle, rgba(99,102,241,0.08) 0%, transparent 68%)",
            animation: "floatOrb 13s ease-in-out infinite reverse",
          }}
        />
        <div
          className="absolute rounded-full pointer-events-none"
          style={{
            width: 200,
            height: 200,
            top: "45%",
            right: "18%",
            background:
              "radial-gradient(circle, rgba(129,140,248,0.06) 0%, transparent 68%)",
            animation: "floatOrb 7s ease-in-out infinite 2s",
          }}
        />

        {/* Content */}
        <div className="relative z-10 flex flex-col h-full px-14 py-12">
          {/* Logo wordmark */}
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-primary-500 to-primary-700 flex items-center justify-center shadow-lg shadow-primary-600/30">
              <Bot className="w-4.5 h-4.5 text-white" style={{ width: 18, height: 18 }} />
            </div>
            <span className="text-dark-200 font-semibold text-base tracking-tight">
              OpsPilot AI
            </span>
          </div>

          {/* Hero copy */}
          <div className="flex-1 flex flex-col justify-center max-w-lg mt-16">
            {/* Live pill */}
            <div
              className="inline-flex items-center gap-2 bg-primary-500/10 border border-primary-500/20 rounded-full px-3 py-1 mb-8 w-fit"
              style={{ animation: "loginFadeIn 0.6s ease both 0.1s" }}
            >
              <span className="relative flex w-2 h-2">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-primary-400 opacity-60" />
                <span className="relative inline-flex rounded-full w-2 h-2 bg-primary-500" />
              </span>
              <span className="text-primary-400 text-xs font-medium">
                AI-Powered DevOps Platform
              </span>
            </div>

            <h1
              className="text-5xl font-bold text-dark-100 leading-[1.12] tracking-tight mb-5"
              style={{ animation: "loginFadeIn 0.6s ease both 0.2s" }}
            >
              Intelligent<br />
              <span className="text-primary-400">infrastructure</span><br />
              operations
            </h1>

            <p
              className="text-dark-400 text-[15px] leading-relaxed mb-12 max-w-md"
              style={{ animation: "loginFadeIn 0.6s ease both 0.3s" }}
            >
              Chat with your clusters, diagnose incidents with AI, and keep your
              infrastructure healthy — all from one unified platform.
            </p>

            {/* Feature list */}
            <div
              className="space-y-3 mb-14"
              style={{ animation: "loginFadeIn 0.6s ease both 0.4s" }}
            >
              {FEATURES.map(({ icon: Icon, label }) => (
                <div key={label} className="flex items-center gap-3 group">
                  <div className="w-7 h-7 rounded-lg bg-dark-800/80 border border-dark-700/60 flex items-center justify-center flex-shrink-0 group-hover:border-primary-500/30 group-hover:bg-primary-500/10 transition-colors duration-200">
                    <Icon className="text-dark-400 group-hover:text-primary-400 transition-colors duration-200" style={{ width: 13, height: 13 }} />
                  </div>
                  <span className="text-dark-400 text-sm group-hover:text-dark-300 transition-colors duration-200">
                    {label}
                  </span>
                </div>
              ))}
            </div>

            {/* Stats bar */}
            <div
              className="grid grid-cols-4 gap-6 pt-8 border-t border-dark-700/40"
              style={{ animation: "loginFadeIn 0.6s ease both 0.5s" }}
            >
              {STATS.map(({ value, label }) => (
                <div key={label}>
                  <div className="text-xl font-bold text-dark-100 tabular-nums">
                    {value}
                  </div>
                  <div className="text-xs text-dark-500 mt-0.5">{label}</div>
                </div>
              ))}
            </div>
          </div>

        </div>
      </div>

      {/* ── Right form panel ─────────────────────────────────────────────── */}
      <div className="flex-1 flex items-center justify-center p-8 relative bg-dark-900/20">
        {/* Subtle right-side texture */}
        <div className="absolute inset-0 bg-gradient-to-br from-dark-900/40 via-dark-950/60 to-dark-950" />

        <div
          className="relative w-full max-w-[360px]"
          style={{ animation: "loginFadeIn 0.5s ease both 0.15s" }}
        >
          {/* Mobile logo */}
          <div className="lg:hidden flex items-center justify-center gap-3 mb-10">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-primary-500 to-primary-700 flex items-center justify-center shadow-lg shadow-primary-600/30">
              <Bot className="w-5 h-5 text-white" />
            </div>
            <span className="text-dark-100 font-bold text-xl tracking-tight">
              OpsPilot AI
            </span>
          </div>

          {/* Card */}
          <div className="bg-dark-800/70 backdrop-blur-md border border-dark-700/50 rounded-2xl p-8 shadow-2xl shadow-black/50">
            {/* Header */}
            <div className="mb-7">
              <h2 className="text-[22px] font-bold text-dark-100 tracking-tight leading-tight">
                Welcome back
              </h2>
              <p className="text-dark-500 text-sm mt-1">
                Sign in to your workspace
              </p>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              {/* Email */}
              <div>
                <label className="block text-[11px] font-semibold text-dark-400 mb-2 uppercase tracking-widest">
                  Email address
                </label>
                <input
                  type="email"
                  className="input text-sm"
                  placeholder="you@company.com"
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  autoComplete="email"
                  required
                />
              </div>

              {/* Password */}
              <div>
                <label className="block text-[11px] font-semibold text-dark-400 mb-2 uppercase tracking-widest">
                  Password
                </label>
                <div className="relative">
                  <input
                    type={showPassword ? "text" : "password"}
                    className="input text-sm pr-11"
                    placeholder="••••••••"
                    value={form.password}
                    onChange={(e) =>
                      setForm({ ...form, password: e.target.value })
                    }
                    autoComplete="current-password"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-dark-500 hover:text-dark-300 transition-colors"
                    tabIndex={-1}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                  >
                    {showPassword ? (
                      <EyeOff style={{ width: 15, height: 15 }} />
                    ) : (
                      <Eye style={{ width: 15, height: 15 }} />
                    )}
                  </button>
                </div>
              </div>

              {/* Submit */}
              <button
                type="submit"
                className="btn-primary w-full flex items-center justify-center gap-2 mt-2"
                style={{ paddingTop: "11px", paddingBottom: "11px" }}
                disabled={loading}
              >
                {loading ? (
                  <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                ) : (
                  <Lock style={{ width: 14, height: 14 }} />
                )}
                <span className="text-sm font-semibold">
                  {loading ? "Signing in…" : "Sign in"}
                </span>
              </button>
            </form>

            {/* Footer note */}
            <div className="mt-6 pt-5 border-t border-dark-700/40">
              <div className="flex items-start gap-2.5">
                <Shield
                  className="text-dark-600 flex-shrink-0 mt-px"
                  style={{ width: 13, height: 13 }}
                />
                <p className="text-xs text-dark-500 leading-relaxed">
                  Access is invite-only. Contact your OpsPilot administrator to
                  request an account.
                </p>
              </div>
            </div>
          </div>

          {/* Bottom meta */}
          <div className="text-center mt-5 space-y-1">
            <p className="text-[11px] text-dark-600">
              © {new Date().getFullYear()} Manil Grover · MIT License ·{" "}
              <span className="text-dark-500">OpsPilot — DevOps Intelligence Platform</span>
            </p>
            <p className="text-[11px] text-dark-600">
              Built by{" "}
              <span className="text-dark-500 font-medium">Manil Grover</span>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
