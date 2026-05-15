"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import Sidebar from "@/components/Sidebar";
import { useAuthStore } from "@/stores/auth";
import { useThemeStore } from "@/stores/theme";
import { healthApi } from "@/lib/api";
import { Moon, Sun, Settings2, User, Activity, Database, Brain, Server } from "lucide-react";

export default function SettingsPage() {
  const router = useRouter();
  const { fetchUser, user, logout } = useAuthStore();
  const { theme, toggleTheme } = useThemeStore();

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
      </main>
    </div>
  );
}
