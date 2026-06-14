"use client";


import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { dashboardApi } from "@/lib/api";
import { useAuthStore } from "@/stores/auth";
import { useDashboardLayoutStore, type DashboardCardId } from "@/stores/ui";
import { useRequireAuth } from "@/hooks/useRequireAuth";
import { PageLayout } from "@/components/PageLayout";
import { ErrorCard } from "@/components/ErrorCard";
import { ListRowsSkeleton } from "@/components/LoadingSkeleton";
import { HealthStrip } from "@/components/ui/HealthStrip";
import { severityBadgeClass, incidentStatusBadgeClass } from "@/lib/severity";
import {
  AlertTriangle,
  CheckCircle,
  FileText,
  ArrowUpRight,
  DollarSign,
  TrendingDown,
  Box,
  Server,
  LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { PieChart, Pie, Cell, ResponsiveContainer } from "recharts";

// Fixed, saturated segment colors that stay legible on both black and white.
const SEVERITY_ORDER = ["critical", "high", "medium", "low"] as const;
const SEVERITY_COLORS: Record<string, string> = {
  critical: "#EF4444",
  high: "#F97316",
  medium: "#F59E0B",
  low: "#10B981",
};

function SeverityDonut({ incidents }: { incidents: { severity: string }[] }) {
  const counts = SEVERITY_ORDER.map((sev) => ({
    name: sev,
    value: incidents.filter((i) => i.severity === sev).length,
  })).filter((d) => d.value > 0);
  const total = counts.reduce((a, d) => a + d.value, 0);
  if (!total) return null;

  return (
    <div className="flex items-center gap-5 mb-4 pb-4 border-b border-dark-700/40">
      <div className="relative w-28 h-28 flex-shrink-0">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={counts}
              dataKey="value"
              nameKey="name"
              innerRadius={34}
              outerRadius={52}
              paddingAngle={2}
              stroke="none"
            >
              {counts.map((d) => (
                <Cell key={d.name} fill={SEVERITY_COLORS[d.name]} />
              ))}
            </Pie>
          </PieChart>
        </ResponsiveContainer>
        <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
          <span className="text-2xl font-bold text-dark-100 leading-none">{total}</span>
          <span className="text-[10px] uppercase tracking-wider text-dark-500 mt-0.5">total</span>
        </div>
      </div>
      <div className="space-y-1.5">
        {counts.map((d) => (
          <div key={d.name} className="flex items-center gap-2 text-sm">
            <span className="w-2.5 h-2.5 rounded-sm" style={{ backgroundColor: SEVERITY_COLORS[d.name] }} />
            <span className="text-dark-300 capitalize w-16">{d.name}</span>
            <span className="text-dark-100 font-semibold">{d.value}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

type SubStat = {
  label: string;
  value: string | number;
  icon: LucideIcon;
  color: string;
  bg: string;
  border: string;
};

function SubStatCard({ stat, loading }: { stat: SubStat; loading: boolean }) {
  const Icon = stat.icon;
  return (
    <div className="rounded-xl bg-dark-900/50 border border-dark-700/30 p-4 flex items-center gap-3">
      <div className={`w-10 h-10 rounded-lg flex items-center justify-center flex-shrink-0 ${stat.bg} border ${stat.border}`}>
        <Icon className={`w-4.5 h-4.5 ${stat.color}`} />
      </div>
      <div className="min-w-0">
        <p className="text-[10px] uppercase tracking-wider text-dark-500 font-medium truncate">{stat.label}</p>
        {loading ? (
          <div className="h-6 w-12 mt-1 bg-dark-700/40 rounded-lg animate-pulse" />
        ) : (
          <p className="text-xl font-bold text-dark-100 mt-0.5 tabular-nums">{stat.value}</p>
        )}
      </div>
    </div>
  );
}

type Kpi = {
  label: string;
  value: string | number;
  icon: LucideIcon;
  color: string;
  bg: string;
  border: string;
  href: string;
};

function KpiTile({ kpi, loading }: { kpi: Kpi; loading: boolean }) {
  const Icon = kpi.icon;
  return (
    <Link
      href={kpi.href}
      className="card !p-4 flex items-center gap-3.5 hover:border-dark-600/70 hover:bg-dark-800 transition-all duration-200 group"
    >
      <div className={`w-11 h-11 rounded-xl flex items-center justify-center flex-shrink-0 ${kpi.bg} border ${kpi.border}`}>
        <Icon className={`w-5 h-5 ${kpi.color}`} />
      </div>
      <div className="min-w-0">
        <p className="text-[10px] uppercase tracking-wider text-dark-500 font-medium truncate">{kpi.label}</p>
        {loading ? (
          <div className="h-7 w-14 mt-1 bg-dark-700/40 rounded-lg animate-pulse" />
        ) : (
          <p className={`text-2xl font-bold mt-0.5 leading-none tabular-nums ${kpi.color}`}>{kpi.value}</p>
        )}
      </div>
      <ArrowUpRight className="w-4 h-4 text-dark-600 group-hover:text-dark-400 ml-auto flex-shrink-0 transition-colors" />
    </Link>
  );
}

function DashboardGroup({
  title,
  icon: GroupIcon,
  iconColor,
  href,
  subStats,
  loading,
  children,
}: {
  title: string;
  icon: LucideIcon;
  iconColor: string;
  href: string;
  subStats: SubStat[];
  loading: boolean;
  children?: React.ReactNode;
}) {
  return (
    <div className="card">
      <div className="flex items-center justify-between mb-4">
        <h2 className="section-title">
          <div className={`w-8 h-8 rounded-lg bg-dark-900/80 border border-dark-700/40 flex items-center justify-center`}>
            <GroupIcon className={`w-4 h-4 ${iconColor}`} />
          </div>
          {title}
        </h2>
        <Link
          href={href}
          className="text-xs text-primary-400 hover:text-primary-300 font-medium flex items-center gap-1 transition-colors"
        >
          View all <ArrowUpRight className="w-3 h-3" />
        </Link>
      </div>

      {subStats.length > 0 && (
        <div
          className={`grid gap-3 mb-4 ${
            subStats.length >= 3
              ? "grid-cols-1 sm:grid-cols-3"
              : subStats.length === 1
                ? "grid-cols-1"
                : "grid-cols-1 sm:grid-cols-2"
          }`}
        >
          {subStats.map((stat) => (
            <SubStatCard key={stat.label} stat={stat} loading={loading} />
          ))}
        </div>
      )}

      {children && (
        <div className={subStats.length > 0 ? "border-t border-dark-700/40 pt-4" : ""}>{children}</div>
      )}
    </div>
  );
}

export default function DashboardPage() {
  const user = useRequireAuth();
  const token = useAuthStore((s) => s.token);

  // Start all-visible (matches SSR); update from localStorage after hydration.
  // Also subscribe to the store so Settings-page changes reflect immediately.
  const [layoutCards, setLayoutCards] = useState<Array<{ id: DashboardCardId; visible: boolean }>>([
    { id: "incidents",  visible: true },
    { id: "kubernetes", visible: true },
    { id: "logs",       visible: true },
    { id: "cost",       visible: true },
  ]);
  useEffect(() => {
    const raw = localStorage.getItem("dashboard-layout");
    if (raw) {
      try {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) setLayoutCards(parsed);
      } catch {}
    }
    return useDashboardLayoutStore.subscribe((s) => setLayoutCards(s.cards));
  }, []);

  const { data: summary, isLoading, isError, refetch, dataUpdatedAt } = useQuery({
    queryKey: ["dashboard"],
    queryFn: () => dashboardApi.summary().then((r) => r.data),
    enabled: !!(token || user),
    staleTime: 30_000,
    refetchInterval: 30_000,
    retry: 1,
  });

  // Ticks every 5s so the "Updated Xs ago" label stays current.
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 5_000);
    return () => clearInterval(id);
  }, []);
  const updatedSecs = dataUpdatedAt ? Math.max(0, Math.round((now - dataUpdatedAt) / 1000)) : null;

  const k8s = summary?.kubernetes;
  const costByProfile = summary?.cost_by_profile || [];

  // ── Headline KPI strip (cross-domain) ────────────────────────────────────
  const openIncidents = summary?.open_incidents ?? 0;
  const unhealthyPods = k8s?.total_unhealthy_pods ?? 0;
  const savings = summary?.potential_monthly_savings;

  const kpis: Kpi[] = [
    {
      label: "Open Incidents",
      value: openIncidents,
      icon: AlertTriangle,
      color: openIncidents > 0 ? "text-warning" : "text-success",
      bg: openIncidents > 0 ? "bg-warning/10" : "bg-success/10",
      border: openIncidents > 0 ? "border-warning/20" : "border-success/20",
      href: "/incidents",
    },
    {
      label: "Unhealthy Pods",
      value: unhealthyPods,
      icon: Server,
      color: unhealthyPods > 0 ? "text-danger" : "text-dark-400",
      bg: unhealthyPods > 0 ? "bg-danger/10" : "bg-dark-700/20",
      border: unhealthyPods > 0 ? "border-danger/20" : "border-dark-700/30",
      href: "/kubernetes",
    },
    {
      label: "Savings / mo",
      value: savings != null ? `$${Number(savings).toFixed(2)}` : "—",
      icon: TrendingDown,
      color: "text-cteal",
      bg: "bg-cteal/10",
      border: "border-cteal/20",
      href: "/aws/cost",
    },
    {
      label: "Logs Analyzed",
      value: summary?.total_logs_analyzed ?? 0,
      icon: FileText,
      color: "text-cpurple",
      bg: "bg-cpurple/10",
      border: "border-cpurple/20",
      href: "/logs",
    },
  ];

  // ── Per-card detail stats (headline numbers live in the KPI strip) ────────
  const k8sStats: SubStat[] = [
    {
      label: "Clusters",
      value: k8s?.total_clusters ?? 0,
      icon: Box,
      color: "text-info",
      bg: "bg-info/10",
      border: "border-info/20",
    },
    {
      label: "Pods",
      value: k8s?.total_pods ?? 0,
      icon: Server,
      color: "text-primary-400",
      bg: "bg-primary-500/10",
      border: "border-primary-500/20",
    },
  ];

  const costStats: SubStat[] = [
    {
      label: "Findings",
      value: summary?.cost_findings ?? 0,
      icon: DollarSign,
      color: "text-success",
      bg: "bg-success/10",
      border: "border-success/20",
    },
  ];

  return (
    <PageLayout>
        <div className="page-header flex items-center justify-between flex-wrap gap-4">
          <div>
            <h1 className="page-title">Dashboard</h1>
            <p className="page-subtitle flex items-center gap-2">
              Overview by incidents, logs, Kubernetes, and cost
              {updatedSecs !== null && !isLoading && (
                <span className="inline-flex items-center gap-1.5 text-xs text-dark-500">
                  <span className="w-1.5 h-1.5 rounded-full bg-success animate-pulse" />
                  Updated {updatedSecs < 5 ? "just now" : `${updatedSecs}s ago`} · auto-refresh
                </span>
              )}
            </p>
          </div>
          <div className="flex items-center gap-3">
            <HealthStrip />
            <Link href="/chat" className="btn-primary flex items-center gap-2 text-sm">
              Ask AI <ArrowUpRight className="w-4 h-4" />
            </Link>
          </div>
        </div>

        {isError && (
          <div className="mb-6">
            <ErrorCard
              message="Failed to load dashboard. If this persists, restart the backend."
              onRetry={() => refetch()}
            />
          </div>
        )}

        {/* Headline KPI strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-6">
          {kpis.map((kpi) => (
            <KpiTile key={kpi.label} kpi={kpi} loading={isLoading} />
          ))}
        </div>

        {/* Dynamic card grid — order/visibility driven by useDashboardLayoutStore */}
        {(() => {
          const cardMap: Record<DashboardCardId, React.ReactNode> = {
            incidents: (
              <DashboardGroup
                key="incidents"
                title="Incidents"
                icon={AlertTriangle}
                iconColor="text-warning"
                href="/incidents"
                subStats={[]}
                loading={isLoading}
              >
                {!isLoading && summary?.recent_incidents?.length ? (
                  <SeverityDonut incidents={summary.recent_incidents} />
                ) : null}
                <p className="text-[10px] uppercase tracking-wider text-dark-500 font-medium mb-3">Recent</p>
                {isLoading ? (
                  <ListRowsSkeleton rows={3} />
                ) : !summary?.recent_incidents?.length ? (
                  <div className="empty-state !py-8">
                    <CheckCircle className="empty-icon !w-8 !h-8" />
                    <p className="empty-text">No incidents yet</p>
                  </div>
                ) : (
                  <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                    {summary.recent_incidents.map((inc: {
                      id: number;
                      title: string;
                      severity: string;
                      status: string;
                      created_at: string;
                    }) => (
                      <Link
                        key={inc.id}
                        href="/incidents"
                        className="flex items-center justify-between p-3 rounded-xl bg-dark-900/40 hover:bg-dark-900/70 border border-dark-700/20 hover:border-dark-600/40 transition-all group"
                      >
                        <div className="min-w-0 flex-1 pr-3">
                          <p className="text-sm font-medium text-dark-100 truncate group-hover:text-primary-300 transition-colors">
                            {inc.title}
                          </p>
                          <p className="text-[11px] text-dark-500 mt-0.5">
                            {new Date(inc.created_at).toLocaleString()}
                          </p>
                        </div>
                        <div className="flex flex-col gap-1 items-end flex-shrink-0">
                          <span className={severityBadgeClass(inc.severity)}>{inc.severity}</span>
                          <span className={incidentStatusBadgeClass(inc.status)}>{inc.status}</span>
                        </div>
                      </Link>
                    ))}
                  </div>
                )}
              </DashboardGroup>
            ),
            logs: (
              <DashboardGroup
                key="logs"
                title="Logs"
                icon={FileText}
                iconColor="text-cpurple"
                href="/logs"
                subStats={[]}
                loading={isLoading}
              >
                <p className="text-sm text-dark-400 leading-relaxed">
                  Upload application or infrastructure logs and run AI analysis for errors, patterns, and suggested fixes.
                </p>
                <div className="flex flex-wrap gap-2 mt-4">
                  <Link href="/logs" className="btn-primary text-xs !py-2 !px-3">
                    Open Log Analyzer
                  </Link>
                  <Link href="/chat" className="btn-secondary text-xs !py-2 !px-3">
                    Ask AI about logs
                  </Link>
                </div>
              </DashboardGroup>
            ),
            kubernetes: (
              <DashboardGroup
                key="kubernetes"
                title="Kubernetes"
                icon={Box}
                iconColor="text-info"
                href="/kubernetes"
                subStats={k8sStats}
                loading={isLoading}
              >
                {!k8s?.clusters?.length ? (
                  <p className="text-sm text-dark-400">No clusters detected. Configure ~/.kube/config to connect.</p>
                ) : (
                  <div className="space-y-2 max-h-48 overflow-y-auto">
                    {k8s.clusters.map((c: {
                      name: string;
                      context: string;
                      is_current: boolean;
                      pods_total: number;
                      pods_unhealthy: number;
                      deployments: number;
                      services: number;
                      connected: boolean;
                      error?: string;
                    }) => (
                      <Link
                        key={c.context}
                        href="/kubernetes"
                        className="flex items-center justify-between p-3 rounded-xl bg-dark-900/40 hover:bg-dark-900/70 border border-dark-700/20 transition-all group"
                      >
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-dark-100 group-hover:text-primary-300 truncate">
                            {c.name}
                            {c.is_current && <span className="text-[10px] text-primary-500 ml-1.5">current</span>}
                          </p>
                          <p className="text-[11px] text-dark-500 mt-0.5">
                            {c.connected
                              ? `${c.pods_total} pods · ${c.deployments} deploy · ${c.services} svc`
                              : c.error || "Unreachable"}
                          </p>
                        </div>
                        {c.connected && c.pods_unhealthy > 0 && (
                          <span className="badge badge-red flex-shrink-0">{c.pods_unhealthy} unhealthy</span>
                        )}
                        {c.connected && c.pods_unhealthy === 0 && c.pods_total > 0 && (
                          <CheckCircle className="w-4 h-4 text-success flex-shrink-0" />
                        )}
                      </Link>
                    ))}
                  </div>
                )}
                <Link href="/kubernetes" className="btn-primary text-xs !py-2 !px-3 mt-4 inline-flex">
                  Open Kubernetes
                </Link>
              </DashboardGroup>
            ),
            cost: (
              <DashboardGroup
                key="cost"
                title="Cost"
                icon={DollarSign}
                iconColor="text-success"
                href="/aws/cost"
                subStats={costStats}
                loading={isLoading}
              >
                {costByProfile.length > 0 ? (
                  <>
                    <p className="text-[10px] uppercase tracking-wider text-dark-500 font-medium mb-3">Savings by AWS account</p>
                    <div className="space-y-2 max-h-40 overflow-y-auto">
                      {costByProfile.map((p: {
                        profile_name: string;
                        total_potential_savings: number;
                        findings_count: number;
                        total_estimated_monthly_cost: number;
                      }) => (
                        <Link
                          key={p.profile_name}
                          href="/aws/cost"
                          className="flex items-center justify-between p-3 rounded-xl bg-dark-900/40 hover:bg-dark-900/70 border border-dark-700/20 transition-all group"
                        >
                          <div>
                            <p className="text-sm font-medium text-dark-100 group-hover:text-primary-300">{p.profile_name}</p>
                            <p className="text-[11px] text-dark-500">{p.findings_count} findings · ${p.total_estimated_monthly_cost.toFixed(2)} waste</p>
                          </div>
                          <p className="text-sm font-bold text-success">${p.total_potential_savings.toFixed(2)}/mo</p>
                        </Link>
                      ))}
                    </div>
                  </>
                ) : (
                  <p className="text-sm text-dark-400">Run a cost scan per AWS profile to see account-level savings.</p>
                )}
                <div className="flex flex-wrap gap-2 mt-4">
                  <Link href="/aws/cost" className="btn-primary text-xs !py-2 !px-3">
                    Cost Dashboard
                  </Link>
                  <Link href="/aws" className="btn-secondary text-xs !py-2 !px-3">
                    AWS Credentials
                  </Link>
                </div>
              </DashboardGroup>
            ),
          };

          const visible = layoutCards.filter((c) => c.visible);
          const mid = Math.ceil(visible.length / 2);
          const col1 = visible.slice(0, mid);
          const col2 = visible.slice(mid);

          return (
            <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 items-start">
              <div className="space-y-6">{col1.map((c) => cardMap[c.id])}</div>
              {col2.length > 0 && (
                <div className="space-y-6">{col2.map((c) => cardMap[c.id])}</div>
              )}
            </div>
          );
        })()}
    </PageLayout>
  );
}
