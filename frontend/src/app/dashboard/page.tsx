"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { dashboardApi } from "@/lib/api";
import { useAuthStore } from "@/stores/auth";
import Sidebar from "@/components/Sidebar";
import { AlertTriangle, CheckCircle, FileText, Activity, ArrowUpRight } from "lucide-react";
import Link from "next/link";

export default function DashboardPage() {
  const router = useRouter();
  const { fetchUser, user } = useAuthStore();

  useEffect(() => {
    if (!localStorage.getItem("token")) { router.push("/login"); return; }
    fetchUser();
  }, [fetchUser, router]);

  const { data: summary, isLoading } = useQuery({
    queryKey: ["dashboard"],
    queryFn: () => dashboardApi.summary().then((r) => r.data),
    enabled: !!user,
  });

  const stats = [
    { label: "Total Incidents", value: summary?.total_incidents ?? 0, icon: Activity, color: "text-blue-400", bg: "bg-blue-500/10", border: "border-blue-500/20" },
    { label: "Open Incidents", value: summary?.open_incidents ?? 0, icon: AlertTriangle, color: "text-amber-400", bg: "bg-amber-500/10", border: "border-amber-500/20" },
    { label: "Resolved", value: summary?.resolved_incidents ?? 0, icon: CheckCircle, color: "text-emerald-400", bg: "bg-emerald-500/10", border: "border-emerald-500/20" },
    { label: "Logs Analyzed", value: summary?.total_logs_analyzed ?? 0, icon: FileText, color: "text-purple-400", bg: "bg-purple-500/10", border: "border-purple-500/20" },
  ];

  const severityBadge: Record<string, string> = { critical: "badge-red", high: "badge-orange", medium: "badge-yellow", low: "badge-green" };
  const statusBadge: Record<string, string> = { resolved: "badge-green", open: "badge-red", investigating: "badge-yellow", identified: "badge-blue", monitoring: "badge-purple" };

  return (
    <div className="flex">
      <Sidebar />
      <main className="ml-64 flex-1 p-8 min-h-screen">
        <div className="page-header flex items-center justify-between">
          <div>
            <h1 className="page-title">Dashboard</h1>
            <p className="page-subtitle">System overview and health at a glance</p>
          </div>
          <Link href="/chat" className="btn-primary flex items-center gap-2 text-sm">
            Ask AI <ArrowUpRight className="w-4 h-4" />
          </Link>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5 mb-8">
          {stats.map((stat) => {
            const Icon = stat.icon;
            return (
              <div key={stat.label} className="stat-card">
                <div className={`stat-icon ${stat.bg} border ${stat.border}`}>
                  <Icon className={`w-5 h-5 ${stat.color}`} />
                </div>
                <div>
                  <p className="text-xs text-dark-400 font-medium uppercase tracking-wide">{stat.label}</p>
                  <p className="text-2xl font-bold text-dark-100 mt-0.5">{isLoading ? "—" : stat.value}</p>
                </div>
              </div>
            );
          })}
        </div>

        <div className="card">
          <div className="flex items-center justify-between mb-5">
            <h2 className="section-title">Recent Incidents</h2>
            <Link href="/incidents" className="text-xs text-primary-400 hover:text-primary-300 font-medium flex items-center gap-1">
              View all <ArrowUpRight className="w-3 h-3" />
            </Link>
          </div>
          {isLoading ? (
            <div className="text-center py-10 text-dark-400 text-sm">Loading...</div>
          ) : !summary?.recent_incidents?.length ? (
            <div className="empty-state !py-10">
              <CheckCircle className="empty-icon !w-10 !h-10" />
              <p className="empty-text">No incidents yet — looking good!</p>
            </div>
          ) : (
            <div className="space-y-2">
              {summary.recent_incidents.map((inc: any) => (
                <Link key={inc.id} href="/incidents" className="flex items-center justify-between p-4 rounded-xl bg-dark-900/50 hover:bg-dark-900/80 transition-colors group">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-dark-100 truncate group-hover:text-primary-300 transition-colors">{inc.title}</p>
                    <p className="text-xs text-dark-500 mt-1">{new Date(inc.created_at).toLocaleString()}</p>
                  </div>
                  <div className="flex items-center gap-2 ml-4 flex-shrink-0">
                    <span className={`badge ${severityBadge[inc.severity] || "badge-gray"}`}>{inc.severity}</span>
                    <span className={`badge ${statusBadge[inc.status] || "badge-gray"}`}>{inc.status}</span>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
