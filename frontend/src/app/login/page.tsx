"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useAuthStore } from "@/stores/auth";
import { Bot, UserPlus, LogIn } from "lucide-react";
import toast from "react-hot-toast";

export default function LoginPage() {
  const router = useRouter();
  const { login, register } = useAuthStore();
  const [isRegister, setIsRegister] = useState(false);
  const [loading, setLoading] = useState(false);
  const [form, setForm] = useState({ email: "", username: "", password: "", fullName: "" });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      if (isRegister) {
        await register(form.email, form.username, form.password, form.fullName);
        toast.success("Account created! Please login.");
        setIsRegister(false);
      } else {
        await login(form.email, form.password);
        router.push("/dashboard");
      }
    } catch (err: any) {
      toast.error(err.response?.data?.detail || "Something went wrong");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex">
      <div className="hidden lg:flex lg:w-1/2 relative overflow-hidden">
        <div className="absolute inset-0 bg-gradient-to-br from-primary-900/40 via-dark-950 to-dark-950" />
        <div className="relative z-10 flex flex-col justify-center px-16">
          <div className="flex items-center gap-4 mb-8">
            <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-primary-500 to-primary-700 flex items-center justify-center shadow-2xl shadow-primary-600/30">
              <Bot className="w-7 h-7 text-white" />
            </div>
            <div>
              <h1 className="text-3xl font-bold text-dark-100 tracking-tight">OpsPilot AI</h1>
              <p className="text-primary-400/80 text-sm font-medium">DevOps Intelligence Platform</p>
            </div>
          </div>
          <p className="text-dark-300 text-lg leading-relaxed max-w-md mb-10">
            AI-powered infrastructure management. Chat with your clusters, analyze logs, track incidents — all in one place.
          </p>
          <div className="space-y-4">
            {["Infrastructure Chat with live K8s context", "AI-powered Log Analysis & RCA", "Incident tracking with auto-detection", "AWS & Kubernetes integration"].map((f) => (
              <div key={f} className="flex items-center gap-3">
                <div className="w-1.5 h-1.5 rounded-full bg-primary-500" />
                <span className="text-dark-300 text-sm">{f}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="flex-1 flex items-center justify-center p-8">
        <div className="w-full max-w-md">
          <div className="lg:hidden flex items-center justify-center gap-3 mb-10">
            <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-primary-500 to-primary-700 flex items-center justify-center">
              <Bot className="w-6 h-6 text-white" />
            </div>
            <h1 className="text-2xl font-bold text-dark-100">OpsPilot AI</h1>
          </div>

          <div className="card">
            <div className="mb-6">
              <h2 className="text-xl font-bold text-dark-100">{isRegister ? "Create your account" : "Welcome back"}</h2>
              <p className="text-dark-400 text-sm mt-1">{isRegister ? "Get started with OpsPilot AI" : "Sign in to your account"}</p>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-dark-300 mb-1.5 uppercase tracking-wide">Email</label>
                <input type="email" className="input" placeholder="you@company.com" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} required />
              </div>
              {isRegister && (
                <>
                  <div>
                    <label className="block text-xs font-medium text-dark-300 mb-1.5 uppercase tracking-wide">Username</label>
                    <input type="text" className="input" placeholder="johndoe" value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value })} required />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-dark-300 mb-1.5 uppercase tracking-wide">Full Name</label>
                    <input type="text" className="input" placeholder="John Doe" value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} />
                  </div>
                </>
              )}
              <div>
                <label className="block text-xs font-medium text-dark-300 mb-1.5 uppercase tracking-wide">Password</label>
                <input type="password" className="input" placeholder="••••••••" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} required />
              </div>
              <button type="submit" className="btn-primary w-full flex items-center justify-center gap-2 !py-3" disabled={loading}>
                {loading ? <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                  : isRegister ? <><UserPlus className="w-4 h-4" /> Create Account</>
                  : <><LogIn className="w-4 h-4" /> Sign In</>}
              </button>
            </form>

            <div className="mt-6 pt-5 border-t border-dark-700/50 text-center">
              <button onClick={() => setIsRegister(!isRegister)} className="text-sm text-primary-400 hover:text-primary-300 font-medium transition-colors">
                {isRegister ? "Already have an account? Sign in" : "Need an account? Register"}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
