"use client";


import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { awsApi, costApi } from "@/lib/api";
import { useRequireFeature } from "@/hooks/useRequireFeature";
import { AWS_COMMON_REGIONS, isKnownAwsRegion } from "@/lib/awsRegions";
import { PageLayout } from "@/components/PageLayout";
import { LoadingSpinner } from "@/components/LoadingSkeleton";
import { DollarSign, Scan, Loader2, TrendingDown, Server, HardDrive, Database, BarChart3, ArrowRightLeft, Trash2 } from "lucide-react";
import toast from "react-hot-toast";

const serviceIcon: Record<string, typeof Server> = {
  EC2: Server,
  EBS: HardDrive,
  RDS: Database,
};

export default function AwsCostPage() {
  const user = useRequireFeature("cost");
  const queryClient = useQueryClient();
  const [profileName, setProfileName] = useState("");
  const [credentialId, setCredentialId] = useState<number | "">("");
  const [region, setRegion] = useState("us-east-1");
  const [useAsync, setUseAsync] = useState(false);
  const [explorerDays, setExplorerDays] = useState(30);
  const [profileFilter, setProfileFilter] = useState<string | null>(null);
  const [explorerData, setExplorerData] = useState<{
    period_start: string;
    period_end: string;
    total_spend: number;
    currency: string;
    by_service: { service: string; amount: number; percent_of_total: number }[];
    rightsizing: {
      instance_id: string;
      instance_name: string;
      current_type: string;
      recommended_type: string;
      estimated_monthly_savings: number;
      finding_reason: string;
      region: string;
    }[];
    forecast_next_month?: number;
    error?: string;
  } | null>(null);


  const { data: profiles } = useQuery({
    queryKey: ["awsProfiles"],
    queryFn: () => awsApi.getProfiles().then((r) => r.data),
    enabled: !!user,
  });

  const { data: summary, isLoading: summaryLoading } = useQuery({
    queryKey: ["costSummary"],
    queryFn: () => costApi.summary().then((r) => r.data),
    enabled: !!user,
  });

  const { data: reports, isLoading: reportsLoading } = useQuery({
    queryKey: ["costReports"],
    queryFn: () => costApi.reports().then((r) => r.data),
    enabled: !!user,
  });

  const explorerMutation = useMutation({
    mutationFn: () =>
      costApi.explorer({
        profile_name: profileName || undefined,
        credential_id: credentialId ? Number(credentialId) : undefined,
        region,
        days: explorerDays,
      }),
    onSuccess: (res) => {
      setExplorerData(res.data);
      if (res.data.error) toast.error(res.data.error);
      else toast.success("Cost Explorer data loaded");
    },
    onError: (err: { response?: { data?: { detail?: string } } }) =>
      toast.error(err.response?.data?.detail || "Cost Explorer failed"),
  });

  const scanMutation = useMutation({
    mutationFn: () =>
      costApi.scan({
        profile_name: profileName || undefined,
        credential_id: credentialId ? Number(credentialId) : undefined,
        region,
        async_scan: useAsync,
      }),
    onSuccess: (res) => {
      const d = res.data;
      if (d.status === "queued") {
        toast.success(d.message || "Scan queued");
      } else if (d.unchanged || d.status === "unchanged") {
        toast(d.message || "No changes — stored findings already match this scan.", { duration: 4500 });
      } else {
        toast.success(`Updated ${d.findings_count} finding(s) for this AWS profile`);
      }
      queryClient.invalidateQueries({ queryKey: ["costSummary"] });
      queryClient.invalidateQueries({ queryKey: ["costReports"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard"] });
    },
    onError: (err: { response?: { data?: { detail?: string } } }) =>
      toast.error(err.response?.data?.detail || "Scan failed"),
  });

  const resetMutation = useMutation({
    mutationFn: () => costApi.resetReports(),
    onSuccess: (res) => {
      toast.success(`Removed ${res.data.deleted} stored cost finding(s).`);
      setProfileFilter(null);
      queryClient.invalidateQueries({ queryKey: ["costSummary"] });
      queryClient.invalidateQueries({ queryKey: ["costReports"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard"] });
    },
    onError: (err: { response?: { data?: { detail?: string } } }) =>
      toast.error(err.response?.data?.detail || "Reset failed"),
  });

  const detected = profiles?.detected_profiles || [];
  const saved = profiles?.saved_credentials || [];
  const byProfile = summary?.by_profile || [];
  const filteredReports = (reports || []).filter(
    (r: { aws_profile?: string }) => !profileFilter || (r.aws_profile || "unknown") === profileFilter
  );

  const isAdmin = user?.role === "admin";

  return (
    <PageLayout>
        <div className="page-header flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
          <div>
            <h1 className="page-title">AWS Cost Optimization</h1>
            <p className="page-subtitle">Cost Explorer API, rightsizing recommendations, and resource waste scans</p>
          </div>
          {isAdmin ? (
            <button
              type="button"
              onClick={() => {
                if (
                  typeof window !== "undefined" &&
                  window.confirm(
                    "Remove all stored cost findings for your user? This cannot be undone. You can run new scans afterward."
                  )
                ) {
                  resetMutation.mutate();
                }
              }}
              disabled={resetMutation.isPending}
              className="btn-secondary text-sm flex items-center gap-2 border-danger/25 text-danger hover:bg-danger/10 hover:border-danger/40 self-start"
            >
              {resetMutation.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4" />}
              Reset all cost data
            </button>
          ) : null}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5 mb-8">
          <div className="stat-card">
            <div className="stat-icon bg-success/10 border border-success/20">
              <TrendingDown className="w-5 h-5 text-success" />
            </div>
            <div>
              <p className="text-xs text-dark-400 font-medium uppercase tracking-wide">Potential Savings / mo</p>
              <p className="text-2xl font-bold text-dark-100 mt-0.5">
                {summaryLoading ? "—" : `$${summary?.total_potential_savings?.toFixed(2) ?? "0.00"}`}
              </p>
            </div>
          </div>
          <div className="stat-card">
            <div className="stat-icon bg-warning/10 border border-warning/20">
              <DollarSign className="w-5 h-5 text-warning" />
            </div>
            <div>
              <p className="text-xs text-dark-400 font-medium uppercase tracking-wide">Est. Waste / mo</p>
              <p className="text-2xl font-bold text-dark-100 mt-0.5">
                {summaryLoading ? "—" : `$${summary?.total_estimated_monthly_cost?.toFixed(2) ?? "0.00"}`}
              </p>
            </div>
          </div>
          <div className="stat-card">
            <div className="stat-icon bg-info/10 border border-info/20">
              <Scan className="w-5 h-5 text-info" />
            </div>
            <div>
              <p className="text-xs text-dark-400 font-medium uppercase tracking-wide">Findings</p>
              <p className="text-2xl font-bold text-dark-100 mt-0.5">{summaryLoading ? "—" : summary?.total_findings ?? 0}</p>
            </div>
          </div>
        </div>

        {byProfile.length > 0 && (
          <div className="mb-8">
            <h2 className="section-title mb-4">Savings by AWS profile</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {byProfile.map((p: {
                profile_name: string;
                findings_count: number;
                total_potential_savings: number;
                total_estimated_monthly_cost: number;
              }) => {
                const active = profileFilter === p.profile_name;
                return (
                  <button
                    key={p.profile_name}
                    type="button"
                    onClick={() => setProfileFilter(active ? null : p.profile_name)}
                    className={`stat-card text-left transition-all ${
                      active ? "ring-2 ring-primary-500/50 border-primary-500/30" : "hover:border-dark-600/50"
                    }`}
                  >
                    <div className="stat-icon bg-primary-600/15 border border-primary-500/20">
                      <DollarSign className="w-5 h-5 text-primary-400" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-dark-100 truncate">{p.profile_name}</p>
                      <p className="text-2xl font-bold text-success mt-1">${p.total_potential_savings.toFixed(2)}<span className="text-xs font-normal text-dark-500">/mo</span></p>
                      <p className="text-xs text-dark-500 mt-1">{p.findings_count} findings · ${p.total_estimated_monthly_cost.toFixed(2)} waste</p>
                    </div>
                  </button>
                );
              })}
            </div>
            {profileFilter && (
              <p className="text-xs text-dark-500 mt-3">
                Showing findings for <span className="text-primary-400">{profileFilter}</span>.{" "}
                <button type="button" className="text-primary-400 hover:underline" onClick={() => setProfileFilter(null)}>
                  Clear filter
                </button>
              </p>
            )}
          </div>
        )}

        <div className="card mb-8">
          <h2 className="section-title mb-4 flex items-center gap-2">
            <Scan className="w-5 h-5 text-primary-400" /> Run Cost Scan
          </h2>
          <p className="text-xs text-dark-500 mb-4">
            Each scan replaces stored waste findings for the selected AWS profile. If the result is identical to what is already saved, nothing is written.
          </p>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-[10px] uppercase tracking-wider text-dark-500 font-medium mb-1.5">AWS Profile</label>
              <select
                className="input"
                value={profileName}
                onChange={(e) => {
                  setProfileName(e.target.value);
                  setCredentialId("");
                }}
              >
                <option value="">— Select profile —</option>
                {detected.map((p: { profile_name: string }) => (
                  <option key={p.profile_name} value={p.profile_name}>
                    {p.profile_name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[10px] uppercase tracking-wider text-dark-500 font-medium mb-1.5">Or Saved Credential</label>
              <select
                className="input"
                value={credentialId}
                onChange={(e) => {
                  setCredentialId(e.target.value ? Number(e.target.value) : "");
                  setProfileName("");
                }}
              >
                <option value="">— Select credential —</option>
                {saved.map((c: { id: number; profile_name: string }) => (
                  <option key={c.id} value={c.id}>
                    {c.profile_name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[10px] uppercase tracking-wider text-dark-500 font-medium mb-1.5">Region</label>
              <select className="input" value={region} onChange={(e) => setRegion(e.target.value)}>
                {!isKnownAwsRegion(region) && region ? (
                  <option value={region}>{region} (custom)</option>
                ) : null}
                {AWS_COMMON_REGIONS.map((r) => (
                  <option key={r.code} value={r.code}>
                    {r.code} — {r.label}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <label className="flex items-center gap-2 mt-4 text-sm text-dark-400">
            <input type="checkbox" checked={useAsync} onChange={(e) => setUseAsync(e.target.checked)} className="rounded" />
            Run in background (Celery)
          </label>
          <button
            onClick={() => scanMutation.mutate()}
            disabled={scanMutation.isPending || (!profileName && !credentialId)}
            className="btn-primary mt-4 flex items-center gap-2 text-sm"
          >
            {scanMutation.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Scan className="w-4 h-4" />}
            {scanMutation.isPending ? "Scanning..." : "Scan Account"}
          </button>
        </div>

        <div className="card mb-8">
          <h2 className="section-title mb-4 flex items-center gap-2">
            <BarChart3 className="w-5 h-5 text-warning" /> AWS Cost Explorer
          </h2>
          <p className="text-xs text-dark-500 mb-4">
            Uses Cost Explorer API (ce:GetCostAndUsage, GetRightsizingRecommendation). Requires IAM permissions on the account.
          </p>
          <div className="flex flex-wrap items-end gap-4 mb-4">
            <div>
              <label className="block text-[10px] uppercase tracking-wider text-dark-500 font-medium mb-1.5">Lookback (days)</label>
              <select className="input w-32" value={explorerDays} onChange={(e) => setExplorerDays(Number(e.target.value))}>
                <option value={7}>7 days</option>
                <option value={30}>30 days</option>
                <option value={90}>90 days</option>
              </select>
            </div>
            <button
              onClick={() => explorerMutation.mutate()}
              disabled={explorerMutation.isPending || (!profileName && !credentialId)}
              className="btn-primary flex items-center gap-2 text-sm"
            >
              {explorerMutation.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <BarChart3 className="w-4 h-4" />}
              {explorerMutation.isPending ? "Loading..." : "Load Cost Explorer"}
            </button>
          </div>

          {explorerData && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="bg-dark-900/50 border border-dark-700/30 rounded-xl p-4">
                  <p className="text-xs text-dark-500">Total spend ({explorerData.period_start} → {explorerData.period_end})</p>
                  <p className="text-2xl font-bold text-dark-100 mt-1">
                    ${explorerData.total_spend.toFixed(2)} <span className="text-sm font-normal text-dark-500">{explorerData.currency}</span>
                  </p>
                </div>
                {explorerData.forecast_next_month != null && (
                  <div className="bg-dark-900/50 border border-dark-700/30 rounded-xl p-4">
                    <p className="text-xs text-dark-500">30-day forecast</p>
                    <p className="text-2xl font-bold text-warning mt-1">${explorerData.forecast_next_month.toFixed(2)}</p>
                  </div>
                )}
                <div className="bg-dark-900/50 border border-dark-700/30 rounded-xl p-4">
                  <p className="text-xs text-dark-500">Rightsizing opportunities</p>
                  <p className="text-2xl font-bold text-success mt-1">{explorerData.rightsizing.length}</p>
                </div>
              </div>

              {explorerData.error && (
                <p className="text-sm text-warning/90 bg-warning/10 border border-warning/20 rounded-lg px-4 py-3">{explorerData.error}</p>
              )}

              {explorerData.by_service.length > 0 && (
                <div>
                  <h3 className="text-sm font-semibold text-dark-200 mb-3">Spend by service</h3>
                  <div className="space-y-2">
                    {explorerData.by_service.slice(0, 15).map((s) => (
                      <div key={s.service} className="flex items-center gap-3">
                        <div className="flex-1 min-w-0">
                          <div className="flex justify-between text-sm mb-1">
                            <span className="text-dark-200 truncate">{s.service}</span>
                            <span className="text-dark-400 font-mono">${s.amount.toFixed(2)}</span>
                          </div>
                          <div className="h-1.5 bg-dark-800 rounded-full overflow-hidden">
                            <div
                              className="h-full bg-gradient-to-r from-warning to-warning rounded-full"
                              style={{ width: `${Math.min(s.percent_of_total, 100)}%` }}
                            />
                          </div>
                        </div>
                        <span className="text-xs text-dark-500 w-10 text-right">{s.percent_of_total}%</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {explorerData.rightsizing.length > 0 && (
                <div>
                  <h3 className="text-sm font-semibold text-dark-200 mb-3 flex items-center gap-2">
                    <ArrowRightLeft className="w-4 h-4 text-primary-400" /> Rightsizing recommendations
                  </h3>
                  <div className="space-y-2">
                    {explorerData.rightsizing.map((r) => (
                      <div key={r.instance_id} className="bg-dark-900/50 border border-dark-700/30 rounded-xl p-4 flex justify-between gap-4">
                        <div>
                          <p className="text-sm font-medium text-dark-100 font-mono">{r.instance_id}</p>
                          <p className="text-xs text-dark-500 mt-0.5">{r.instance_name || r.region}</p>
                          <p className="text-sm text-dark-300 mt-2">
                            {r.current_type} → <span className="text-primary-400">{r.recommended_type}</span>
                          </p>
                          <p className="text-xs text-dark-500 mt-1">{r.finding_reason}</p>
                        </div>
                        <div className="text-right flex-shrink-0">
                          <p className="text-xs text-dark-500">Save / mo</p>
                          <p className="text-lg font-bold text-success">${r.estimated_monthly_savings.toFixed(2)}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        <div className="card">
          <h2 className="section-title mb-4">
            Resource Waste Findings
            {profileFilter && <span className="text-sm font-normal text-dark-500 ml-2">({profileFilter})</span>}
          </h2>
          {reportsLoading ? (
            <LoadingSpinner label="Loading findings…" />
          ) : !reports?.length ? (
            <div className="empty-state !py-10">
              <DollarSign className="empty-icon !w-10 !h-10" />
              <p className="empty-text">No findings yet</p>
              <p className="empty-hint">Run a cost scan to detect stopped EC2, unattached EBS, and stopped RDS</p>
            </div>
          ) : !filteredReports.length ? (
            <div className="empty-state !py-10">
              <p className="empty-text">No findings for this profile</p>
              <button type="button" className="text-primary-400 text-sm mt-2 hover:underline" onClick={() => setProfileFilter(null)}>
                Show all profiles
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              {filteredReports.map((r: {
                id: number;
                service: string;
                aws_profile?: string;
                resource_id?: string;
                finding_type?: string;
                region?: string;
                optimization_recommendation?: string;
                savings_estimate?: number;
              }) => {
                const Icon = serviceIcon[r.service] || Server;
                return (
                  <div key={r.id} className="bg-dark-900/50 border border-dark-700/30 rounded-xl p-4">
                    <div className="flex items-start justify-between gap-4">
                      <div className="flex items-start gap-3">
                        <div className="w-9 h-9 rounded-lg bg-primary-600/15 flex items-center justify-center flex-shrink-0">
                          <Icon className="w-4 h-4 text-primary-400" />
                        </div>
                        <div>
                          <p className="text-sm font-medium text-dark-100">
                            {r.service} · <span className="font-mono text-primary-400">{r.resource_id}</span>
                          </p>
                          <p className="text-xs text-dark-500 mt-0.5">
                            {r.aws_profile && <span className="text-primary-400/80">{r.aws_profile} · </span>}
                            {r.finding_type?.replace(/_/g, " ")} · {r.region}
                          </p>
                          <p className="text-sm text-dark-300 mt-2">{r.optimization_recommendation}</p>
                        </div>
                      </div>
                      <div className="text-right flex-shrink-0">
                        <p className="text-xs text-dark-500">Save / mo</p>
                        <p className="text-lg font-bold text-success">${r.savings_estimate?.toFixed(2)}</p>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
    </PageLayout>
  );
}
