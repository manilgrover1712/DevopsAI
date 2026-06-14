"use client";

interface CostReport {
  id: number;
  service: string;
  aws_profile?: string;
  resource_id?: string;
  finding_type?: string;
  region?: string;
  optimization_recommendation?: string;
  savings_estimate?: number;
}

import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { awsApi, costApi } from "@/lib/api";
import { useRequireFeature } from "@/hooks/useRequireFeature";
import { AWS_COMMON_REGIONS, isKnownAwsRegion } from "@/lib/awsRegions";
import { PageLayout } from "@/components/PageLayout";
import { EmptyState } from "@/components/EmptyState";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { StatCard } from "@/components/ui/StatCard";
import { SectionCard } from "@/components/ui/SectionCard";
import { FilterPill } from "@/components/ui/FilterPill";
import { Drawer } from "@/components/ui/Drawer";
import { FormField } from "@/components/ui/FormField";
import {
  DollarSign, Scan, Loader2, TrendingDown, TrendingUp,
  Server, HardDrive, Database, BarChart3, ArrowRightLeft,
  Trash2, ChevronRight, Copy, CheckCheck, Cloud,
} from "lucide-react";
import toast from "react-hot-toast";

const SERVICE_ICON: Record<string, typeof Server> = { EC2: Server, EBS: HardDrive, RDS: Database };
const BAR_COLORS = ["bg-primary-500", "bg-info", "bg-success", "bg-warning", "bg-purple-500"];
const TEXT_COLORS = ["text-primary-400", "text-info", "text-success", "text-warning", "text-purple-400"];

type ActiveTab = "overview" | "explorer" | "scanner";
type ServiceFilter = "All" | "EC2" | "EBS" | "RDS";

interface ExplorerData {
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
}

function FindingDrawerContent({ finding }: { finding: CostReport }) {
  const [copied, setCopied] = useState(false);
  const Icon = SERVICE_ICON[finding.service] || Server;

  const handleCopy = () => {
    navigator.clipboard.writeText(finding.resource_id ?? "");
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-3">
        <div className="w-10 h-10 rounded-xl bg-primary-600/15 flex items-center justify-center flex-shrink-0">
          <Icon className="w-5 h-5 text-primary-400" />
        </div>
        <div>
          <p className="text-sm font-semibold text-dark-100">{finding.service}</p>
          <p className="text-xs text-dark-500">{finding.finding_type?.replace(/_/g, " ")}</p>
        </div>
      </div>

      <div>
        <p className="text-[10px] uppercase tracking-wider font-medium text-dark-500 mb-1.5">Resource ID</p>
        <div className="flex items-center gap-2 bg-dark-900/60 border border-dark-700/40 rounded-lg px-3 py-2">
          <code className="text-sm font-mono text-primary-300 flex-1 break-all">{finding.resource_id}</code>
          <button type="button" onClick={handleCopy} className="text-dark-500 hover:text-dark-200 flex-shrink-0 transition-colors" title="Copy resource ID">
            {copied ? <CheckCheck className="w-4 h-4 text-success" /> : <Copy className="w-4 h-4" />}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div className="bg-dark-900/50 border border-dark-700/30 rounded-xl p-3">
          <p className="text-[10px] uppercase tracking-wider font-medium text-dark-500 mb-1">Region</p>
          <p className="text-sm font-mono text-dark-200">{finding.region || "—"}</p>
        </div>
        <div className="bg-dark-900/50 border border-dark-700/30 rounded-xl p-3">
          <p className="text-[10px] uppercase tracking-wider font-medium text-dark-500 mb-1">AWS Profile</p>
          <p className="text-sm text-primary-300 truncate">{finding.aws_profile || "—"}</p>
        </div>
      </div>

      {finding.optimization_recommendation && (
        <div>
          <p className="text-[10px] uppercase tracking-wider font-medium text-dark-500 mb-1.5">Optimization Recommendation</p>
          <p className="text-sm text-dark-200 leading-relaxed">{finding.optimization_recommendation}</p>
        </div>
      )}

      <div className="bg-success/10 border border-success/20 rounded-xl p-4 flex items-center justify-between">
        <p className="text-sm text-success/80">Estimated monthly savings</p>
        <p className="text-2xl font-bold text-success tabular-nums">${finding.savings_estimate?.toFixed(2) ?? "0.00"}</p>
      </div>
    </div>
  );
}

export default function AwsCostPage() {
  const user = useRequireFeature("cost");
  const queryClient = useQueryClient();

  const [activeTab, setActiveTab] = useState<ActiveTab>("overview");
  const [profileName, setProfileName] = useState("");
  const [credentialId, setCredentialId] = useState<number | "">("");
  const [region, setRegion] = useState("us-east-1");
  const [useAsync, setUseAsync] = useState(false);
  const [explorerDays, setExplorerDays] = useState(30);
  const [profileFilter, setProfileFilter] = useState<string | null>(null);
  const [serviceFilter, setServiceFilter] = useState<ServiceFilter>("All");
  const [selectedFinding, setSelectedFinding] = useState<CostReport | null>(null);
  const [resetConfirmOpen, setResetConfirmOpen] = useState(false);
  const [explorerData, setExplorerData] = useState<ExplorerData | null>(null);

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
    mutationFn: () => costApi.explorer({ profile_name: profileName || undefined, credential_id: credentialId ? Number(credentialId) : undefined, region, days: explorerDays }),
    onSuccess: (res) => {
      setExplorerData(res.data);
      if (res.data.error) toast.error(res.data.error);
      else toast.success("Cost Explorer data loaded");
    },
    onError: (err: { response?: { data?: { detail?: string } } }) => toast.error(err.response?.data?.detail || "Cost Explorer failed"),
  });

  const scanMutation = useMutation({
    mutationFn: () => costApi.scan({ profile_name: profileName || undefined, credential_id: credentialId ? Number(credentialId) : undefined, region, async_scan: useAsync }),
    onSuccess: (res) => {
      const d = res.data;
      if (d.status === "queued") toast.success(d.message || "Scan queued");
      else if (d.unchanged || d.status === "unchanged") toast(d.message || "No changes — stored findings already match this scan.", { duration: 4500 });
      else toast.success(`Updated ${d.findings_count} finding(s) for this AWS profile`);
      queryClient.invalidateQueries({ queryKey: ["costSummary"] });
      queryClient.invalidateQueries({ queryKey: ["costReports"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard"] });
    },
    onError: (err: { response?: { data?: { detail?: string } } }) => toast.error(err.response?.data?.detail || "Scan failed"),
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
    onError: (err: { response?: { data?: { detail?: string } } }) => toast.error(err.response?.data?.detail || "Reset failed"),
    onSettled: () => setResetConfirmOpen(false),
  });

  const detected = profiles?.detected_profiles || [];
  const saved = profiles?.saved_credentials || [];
  const byProfile = summary?.by_profile || [];
  const allReports: CostReport[] = reports || [];
  const filteredReports = allReports.filter((r) => !profileFilter || (r.aws_profile || "unknown") === profileFilter);
  const displayReports = filteredReports.filter((r) => serviceFilter === "All" || r.service === serviceFilter);
  const isAdmin = user?.role === "admin";

  const ControlBar = () => (
    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
      <FormField label="AWS Profile">
        <select className="input" value={profileName} onChange={(e) => { setProfileName(e.target.value); setCredentialId(""); }}>
          <option value="">— Select profile —</option>
          {detected.map((p: { profile_name: string }) => <option key={p.profile_name} value={p.profile_name}>{p.profile_name}</option>)}
        </select>
      </FormField>
      <FormField label="Saved Credential">
        <select className="input" value={credentialId} onChange={(e) => { setCredentialId(e.target.value ? Number(e.target.value) : ""); setProfileName(""); }}>
          <option value="">— Select credential —</option>
          {saved.map((c: { id: number; profile_name: string }) => <option key={c.id} value={c.id}>{c.profile_name}</option>)}
        </select>
      </FormField>
      <FormField label="Region">
        <select className="input" value={region} onChange={(e) => setRegion(e.target.value)}>
          {!isKnownAwsRegion(region) && region ? <option value={region}>{region} (custom)</option> : null}
          {AWS_COMMON_REGIONS.map((r) => <option key={r.code} value={r.code}>{r.code} — {r.label}</option>)}
        </select>
      </FormField>
    </div>
  );

  return (
    <PageLayout>
      <div className="page-header">
        <h1 className="page-title">AWS Cost Optimization</h1>
        <p className="page-subtitle">Explorer, rightsizing recommendations, and resource waste findings</p>
      </div>

      {/* Tab bar */}
      <div className="flex items-center gap-2 mb-6 flex-wrap">
        <FilterPill label="Overview"      active={activeTab === "overview"}  onClick={() => setActiveTab("overview")}  icon={TrendingDown} />
        <FilterPill label="Cost Explorer" active={activeTab === "explorer"}  onClick={() => setActiveTab("explorer")}  icon={BarChart3} />
        <FilterPill label="Waste Scanner" active={activeTab === "scanner"}   onClick={() => setActiveTab("scanner")}   icon={Scan} />
      </div>

      {/* Shared control bar */}
      <div className="card mb-6">
        <ControlBar />
      </div>

      {/* ── Overview tab ── */}
      {activeTab === "overview" && (
        <div className="space-y-6">
          {/* KPI cards */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <StatCard label="Potential Savings / mo" value={`$${summary?.total_potential_savings?.toFixed(2) ?? "0.00"}`} icon={TrendingDown} tone="success" loading={summaryLoading} />
            <StatCard label="Est. Waste / mo" value={`$${summary?.total_estimated_monthly_cost?.toFixed(2) ?? "0.00"}`} icon={DollarSign} tone="warning" loading={summaryLoading} />
            <StatCard label="Total Findings" value={summary?.total_findings ?? 0} icon={Scan} tone="info" loading={summaryLoading} />
            <StatCard
              label="30-day Forecast"
              value={explorerData?.forecast_next_month != null ? `$${explorerData.forecast_next_month.toFixed(2)}` : "—"}
              icon={TrendingUp}
              tone={explorerData?.forecast_next_month ? "warning" : "neutral"}
              hint={explorerData ? undefined : "Load Explorer for forecast"}
            />
          </div>

          {/* Savings by profile */}
          {byProfile.length > 0 && (
            <SectionCard title="Savings by Profile" icon={DollarSign} description="Click a profile to filter findings below">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {byProfile.map((p: { profile_name: string; findings_count: number; total_potential_savings: number; total_estimated_monthly_cost: number }) => (
                  <StatCard
                    key={p.profile_name}
                    label={p.profile_name}
                    value={`$${p.total_potential_savings.toFixed(2)}`}
                    icon={DollarSign}
                    tone={profileFilter === p.profile_name ? "primary" : "success"}
                    hint={`${p.findings_count} findings · $${p.total_estimated_monthly_cost.toFixed(2)} waste`}
                    onClick={() => setProfileFilter(profileFilter === p.profile_name ? null : p.profile_name)}
                  />
                ))}
              </div>
              {profileFilter && (
                <p className="text-xs text-dark-500 mt-3">
                  Filtering by <span className="text-primary-400">{profileFilter}</span>.{" "}
                  <button type="button" className="text-primary-400 hover:underline" onClick={() => setProfileFilter(null)}>Clear</button>
                </p>
              )}
            </SectionCard>
          )}

          {/* Findings list */}
          <SectionCard
            title="Resource Waste Findings"
            icon={Scan}
            description={profileFilter ? `Filtered by profile: ${profileFilter}` : "Stopped EC2, unattached EBS, stopped RDS"}
            action={
              <div className="flex items-center gap-1.5 flex-wrap">
                {(["All", "EC2", "EBS", "RDS"] as const).map((s) => {
                  const icon = s === "EC2" ? Server : s === "EBS" ? HardDrive : s === "RDS" ? Database : undefined;
                  const cnt = s === "All" ? filteredReports.length : filteredReports.filter((r) => r.service === s).length;
                  return (
                    <FilterPill key={s} label={s} active={serviceFilter === s} onClick={() => setServiceFilter(s)} icon={icon} count={cnt} />
                  );
                })}
              </div>
            }
          >
            {reportsLoading ? (
              <div className="space-y-2">
                {[1,2,3].map((i) => <div key={i} className="h-20 bg-dark-800/40 rounded-xl animate-pulse" />)}
              </div>
            ) : !allReports.length ? (
              <EmptyState
                icon={Cloud}
                title="No findings yet"
                description="Run a cost scan to detect stopped EC2, unattached EBS, and stopped RDS."
                action={<button type="button" className="btn-primary text-sm mt-3" onClick={() => setActiveTab("scanner")}>Go to Waste Scanner</button>}
              />
            ) : !displayReports.length ? (
              <EmptyState
                icon={Scan}
                title="No findings for this filter"
                description={profileFilter ? "No resources found for the selected profile and service type." : "No resources found for this service type."}
                action={<button type="button" className="text-primary-400 text-sm hover:underline" onClick={() => { setProfileFilter(null); setServiceFilter("All"); }}>Clear filters</button>}
              />
            ) : (
              <div className="space-y-2">
                {displayReports.map((r) => {
                  const Icon = SERVICE_ICON[r.service] || Server;
                  return (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => setSelectedFinding(r)}
                      className="w-full bg-dark-900/50 border border-dark-700/30 rounded-xl p-4 text-left hover:border-dark-600/50 transition-colors group"
                    >
                      <div className="flex items-start justify-between gap-4">
                        <div className="flex items-start gap-3">
                          <div className="w-9 h-9 rounded-lg bg-primary-600/15 flex items-center justify-center flex-shrink-0">
                            <Icon className="w-4 h-4 text-primary-400" />
                          </div>
                          <div className="min-w-0">
                            <p className="text-sm font-medium text-dark-100">
                              {r.service} · <span className="font-mono text-primary-400">{r.resource_id}</span>
                            </p>
                            <p className="text-xs text-dark-500 mt-0.5">
                              {r.aws_profile && <span className="text-primary-400/80">{r.aws_profile} · </span>}
                              {r.finding_type?.replace(/_/g, " ")} · {r.region}
                            </p>
                            <p className="text-sm text-dark-300 mt-1.5 line-clamp-1">{r.optimization_recommendation}</p>
                          </div>
                        </div>
                        <div className="flex items-center gap-2 flex-shrink-0">
                          <div className="text-right">
                            <p className="text-xs text-dark-500">Save / mo</p>
                            <p className="text-lg font-bold text-success">${r.savings_estimate?.toFixed(2)}</p>
                          </div>
                          <ChevronRight className="w-4 h-4 text-dark-600 group-hover:text-dark-400 transition-colors" />
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </SectionCard>
        </div>
      )}

      {/* ── Cost Explorer tab ── */}
      {activeTab === "explorer" && (
        <SectionCard
          title="Cost Explorer"
          icon={BarChart3}
          description="Uses ce:GetCostAndUsage and GetRightsizingRecommendation — requires IAM permissions"
          action={
            <div className="flex items-center gap-3">
              <select className="input w-32 text-sm" value={explorerDays} onChange={(e) => setExplorerDays(Number(e.target.value))}>
                <option value={7}>7 days</option>
                <option value={30}>30 days</option>
                <option value={90}>90 days</option>
              </select>
              <button
                onClick={() => explorerMutation.mutate()}
                disabled={explorerMutation.isPending || (!profileName && !credentialId)}
                className="btn-primary flex items-center gap-2 text-sm"
              >
                {explorerMutation.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <BarChart3 className="w-4 h-4" />}
                {explorerMutation.isPending ? "Loading…" : "Load Explorer"}
              </button>
            </div>
          }
        >
          {!explorerData ? (
            <EmptyState
              icon={BarChart3}
              title="No data loaded"
              description="Select an AWS profile or credential above, then click Load Explorer."
            />
          ) : (
            <div className="space-y-6">
              {explorerData.error && (
                <p className="text-sm text-warning/90 bg-warning/10 border border-warning/20 rounded-lg px-4 py-3">{explorerData.error}</p>
              )}

              {/* Top metrics */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <StatCard
                  label={`Total Spend (${explorerData.period_start} → ${explorerData.period_end})`}
                  value={`$${explorerData.total_spend.toFixed(2)} ${explorerData.currency}`}
                  icon={DollarSign}
                  tone="primary"
                />
                {explorerData.forecast_next_month != null && (
                  <StatCard
                    label="30-day Forecast"
                    value={`$${explorerData.forecast_next_month.toFixed(2)}`}
                    icon={TrendingUp}
                    tone="warning"
                    hint={explorerData.forecast_next_month > explorerData.total_spend ? "↑ above current period" : "↓ below current period"}
                  />
                )}
                <StatCard
                  label="Rightsizing Opportunities"
                  value={explorerData.rightsizing.length}
                  icon={ArrowRightLeft}
                  tone="success"
                  hint={explorerData.rightsizing.length > 0 ? "See recommendations below" : "None found"}
                />
              </div>

              {/* Spend by service */}
              {explorerData.by_service.length > 0 && (
                <div>
                  <h3 className="text-sm font-semibold text-dark-200 mb-3">Spend by service</h3>
                  <div className="space-y-2.5">
                    {explorerData.by_service.slice(0, 15).map((s, i) => (
                      <div key={s.service} className="flex items-center gap-3">
                        <div className="flex-1 min-w-0">
                          <div className="flex justify-between text-sm mb-1">
                            <span className={`font-medium ${TEXT_COLORS[i % TEXT_COLORS.length]}`}>{s.service}</span>
                            <span className="text-dark-300 font-mono tabular-nums">${s.amount.toFixed(2)}</span>
                          </div>
                          <div className="h-1.5 bg-dark-800 rounded-full overflow-hidden">
                            <div
                              className={`h-full rounded-full ${BAR_COLORS[i % BAR_COLORS.length]}`}
                              style={{ width: `${Math.min(s.percent_of_total, 100)}%` }}
                            />
                          </div>
                        </div>
                        <span className="text-xs text-dark-500 w-10 text-right tabular-nums">{s.percent_of_total}%</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Rightsizing recommendations */}
              {explorerData.rightsizing.length > 0 && (
                <div>
                  <h3 className="text-sm font-semibold text-dark-200 mb-3 flex items-center gap-2">
                    <ArrowRightLeft className="w-4 h-4 text-primary-400" /> Rightsizing recommendations
                  </h3>
                  <div className="space-y-2">
                    {explorerData.rightsizing.map((r) => (
                      <div key={r.instance_id} className="bg-dark-900/50 border border-dark-700/30 rounded-xl p-4">
                        <div className="flex items-start justify-between gap-4">
                          <div className="min-w-0 flex-1">
                            <p className="text-sm font-medium text-dark-100 font-mono">{r.instance_id}</p>
                            <p className="text-xs text-dark-500 mt-0.5">{r.instance_name || r.region}</p>
                            <div className="flex items-center gap-2 mt-2 flex-wrap">
                              <span className="text-xs font-mono text-dark-300 bg-dark-800/60 border border-dark-700/40 rounded px-2 py-0.5">{r.current_type}</span>
                              <ChevronRight className="w-3.5 h-3.5 text-dark-600" />
                              <span className="text-xs font-mono text-primary-300 bg-primary-500/10 border border-primary-500/20 rounded px-2 py-0.5">{r.recommended_type}</span>
                            </div>
                            <p className="text-xs text-dark-500 mt-1.5">{r.finding_reason}</p>
                          </div>
                          <span className="inline-block flex-shrink-0 text-xs text-success font-medium bg-success/10 border border-success/20 rounded-full px-2.5 py-1 whitespace-nowrap">
                            Save ${r.estimated_monthly_savings.toFixed(2)}/mo
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </SectionCard>
      )}

      {/* ── Waste Scanner tab ── */}
      {activeTab === "scanner" && (
        <SectionCard
          title="Run Waste Scan"
          icon={Scan}
          description="Each scan replaces stored findings for the selected AWS profile. Identical results are skipped."
        >
          <ControlBar />
          <label className="flex items-center gap-2 mt-4 text-sm text-dark-400 cursor-pointer select-none">
            <input type="checkbox" checked={useAsync} onChange={(e) => setUseAsync(e.target.checked)} className="rounded" />
            Run in background (Celery)
          </label>
          <div className="flex items-center gap-3 mt-5 flex-wrap">
            <button
              onClick={() => scanMutation.mutate()}
              disabled={scanMutation.isPending || (!profileName && !credentialId)}
              className="btn-primary flex items-center gap-2 text-sm"
            >
              {scanMutation.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Scan className="w-4 h-4" />}
              {scanMutation.isPending ? "Scanning…" : "Scan Account"}
            </button>
            {isAdmin && (
              <button
                type="button"
                onClick={() => setResetConfirmOpen(true)}
                disabled={resetMutation.isPending}
                className="btn-secondary text-sm flex items-center gap-2 border-danger/25 text-danger hover:bg-danger/10 hover:border-danger/40"
              >
                {resetMutation.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4" />}
                Reset All Findings
              </button>
            )}
          </div>
          {!profileName && !credentialId && (
            <p className="text-xs text-dark-500 mt-3">Select a profile or saved credential above to enable scanning.</p>
          )}
        </SectionCard>
      )}

      {/* Finding detail drawer */}
      <Drawer
        open={!!selectedFinding}
        onClose={() => setSelectedFinding(null)}
        title={selectedFinding ? `${selectedFinding.service} Finding` : "Finding Detail"}
        subtitle={selectedFinding?.resource_id}
        width="md"
        footer={
          <button onClick={() => setSelectedFinding(null)} className="btn-secondary text-sm ml-auto">Close</button>
        }
      >
        {selectedFinding && <FindingDrawerContent finding={selectedFinding} />}
      </Drawer>

      {/* Reset confirm dialog */}
      <ConfirmDialog
        open={resetConfirmOpen}
        destructive
        title="Reset all cost findings?"
        message="This permanently removes all stored cost findings for your user. You can run new scans afterward."
        confirmLabel="Reset All"
        loading={resetMutation.isPending}
        onCancel={() => setResetConfirmOpen(false)}
        onConfirm={() => resetMutation.mutate()}
      />
    </PageLayout>
  );
}
