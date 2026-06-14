"use client";

import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import {
  awsApi,
  iamApi,
  IamRoleFinding,
  IamAnalyzeResponse,
  AwsProfilesResponse,
} from "@/lib/api";
import { useRequireFeature } from "@/hooks/useRequireFeature";
import { PageLayout } from "@/components/PageLayout";
import { EmptyState } from "@/components/EmptyState";
import { StatCard } from "@/components/ui/StatCard";
import { FilterPill } from "@/components/ui/FilterPill";
import { Drawer } from "@/components/ui/Drawer";
import { FormField } from "@/components/ui/FormField";
import { severityBadgeClass, severityBarClass, severityTextClass } from "@/lib/severity";
import {
  Shield,
  ShieldAlert,
  ShieldCheck,
  AlertTriangle,
  Clock,
  Loader2,
  ChevronRight,
  Lock,
} from "lucide-react";
import toast from "react-hot-toast";

type SeverityFilter = "all" | "critical" | "high" | "medium" | "info";

const SEVERITY_BANNER: Record<string, { bg: string; border: string; text: string; message: string }> = {
  critical: {
    bg: "bg-danger/10",
    border: "border-danger/20",
    text: "text-danger",
    message: "This role has wildcard or IAM admin access that has not been exercised — highest risk.",
  },
  high: {
    bg: "bg-corange/10",
    border: "border-corange/20",
    text: "text-corange",
    message: "Full service access (e.g. s3:*) that has never been used or was last used over 90 days ago.",
  },
  medium: {
    bg: "bg-warning/10",
    border: "border-warning/20",
    text: "text-warning",
    message: "Full service access unused for 31–90 days. Consider restricting to actions actually needed.",
  },
  info: {
    bg: "bg-info/10",
    border: "border-info/20",
    text: "text-info",
    message: "Broad permission grant that is currently active but broader than necessary.",
  },
};

function FindingDrawer({
  finding,
  unusedDays,
  onClose,
}: {
  finding: IamRoleFinding | null;
  unusedDays: number;
  onClose: () => void;
}) {
  if (!finding) return null;
  const banner = SEVERITY_BANNER[finding.severity] ?? SEVERITY_BANNER.info;

  return (
    <Drawer
      open={!!finding}
      onClose={onClose}
      title={finding.role_name}
      subtitle={finding.role_arn}
      width="lg"
      footer={
        <button onClick={onClose} className="btn-secondary text-sm ml-auto">
          Close
        </button>
      }
    >
      <div className="space-y-5">
        {/* Status badges */}
        <div className="flex items-center gap-2 flex-wrap">
          <span className={severityBadgeClass(finding.severity)}>{finding.severity}</span>
          {finding.role_last_used_days_ago === null ? (
            <span className="badge badge-red">Never Used</span>
          ) : (
            <span className="badge badge-gray">{finding.role_last_used_days_ago}d since last use</span>
          )}
          <span className="badge badge-gray">{finding.unused_services.length} unused grant{finding.unused_services.length !== 1 ? "s" : ""}</span>
        </div>

        {/* Severity explanation banner */}
        <div className={`rounded-xl p-4 border ${banner.bg} ${banner.border}`}>
          <div className="flex items-start gap-3">
            <ShieldAlert className={`w-5 h-5 mt-0.5 flex-shrink-0 ${banner.text}`} />
            <p className={`text-sm ${banner.text}`}>{banner.message.replace("90 days", `${unusedDays} days`)}</p>
          </div>
        </div>

        {/* Unused services table */}
        <div>
          <p className="text-[10px] uppercase tracking-wider font-medium text-dark-500 mb-2">
            Unused Permission Grants
          </p>
          <div className="rounded-xl border border-dark-700/40 overflow-hidden">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-dark-700/40 bg-dark-900/60">
                  <th className="text-left text-[10px] uppercase tracking-wider text-dark-500 px-4 py-2.5 font-medium">Service</th>
                  <th className="text-left text-[10px] uppercase tracking-wider text-dark-500 px-4 py-2.5 font-medium">Permission Scope</th>
                  <th className="text-left text-[10px] uppercase tracking-wider text-dark-500 px-4 py-2.5 font-medium">Last Accessed</th>
                  <th className="text-left text-[10px] uppercase tracking-wider text-dark-500 px-4 py-2.5 font-medium">Granting Policy</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-dark-700/30">
                {finding.unused_services.map((s, i) => (
                  <tr key={i} className="bg-dark-900/30 hover:bg-dark-800/40 transition-colors">
                    <td className="px-4 py-3">
                      <code className="text-xs font-mono text-primary-300">{s.service}</code>
                    </td>
                    <td className="px-4 py-3">
                      <code className="text-xs font-mono text-warning">{s.permission_scope}</code>
                    </td>
                    <td className="px-4 py-3">
                      {s.last_accessed_days_ago === null ? (
                        <span className="badge badge-red text-[10px]">Never</span>
                      ) : (
                        <span className="text-dark-300 text-xs">{s.last_accessed_days_ago}d ago</span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <span className="text-xs text-dark-400 font-mono">{s.policy_name}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Recommendation */}
        <div className="bg-dark-900/40 border border-dark-700/30 rounded-xl p-4">
          <p className="text-[10px] uppercase tracking-wider font-medium text-dark-500 mb-1.5">Recommendation</p>
          <p className="text-xs text-dark-300 leading-relaxed">
            Review each grant above. If the service is not needed by this role, remove or restrict the
            permission to the minimum required actions. Use IAM Access Analyzer or the least-privilege
            policy generator to identify specific actions actually used.
          </p>
        </div>
      </div>
    </Drawer>
  );
}

export default function IamAnalyzerPage() {
  const user = useRequireFeature("aws");

  const [profileName, setProfileName] = useState("");
  const [credentialId, setCredentialId] = useState<number | "">("");
  const [unusedDays, setUnusedDays] = useState(90);
  const [maxRoles, setMaxRoles] = useState(50);
  const [severityFilter, setSeverityFilter] = useState<SeverityFilter>("all");
  const [selectedFinding, setSelectedFinding] = useState<IamRoleFinding | null>(null);
  const [analyzeData, setAnalyzeData] = useState<IamAnalyzeResponse | null>(null);

  const { data: profiles } = useQuery<AwsProfilesResponse>({
    queryKey: ["awsProfiles"],
    queryFn: () => awsApi.getProfiles().then((r) => r.data),
    enabled: !!user,
  });

  const analyzeMutation = useMutation({
    mutationFn: () =>
      iamApi.analyze({
        profile_name: profileName || undefined,
        credential_id: credentialId ? Number(credentialId) : undefined,
        unused_days: unusedDays,
        max_roles: maxRoles,
      }),
    onSuccess: (res) => {
      setAnalyzeData(res.data);
      if (res.data.error) {
        toast.error(res.data.error);
      } else {
        const count = res.data.findings.length;
        toast.success(
          count === 0
            ? `No overpermissive roles found (${res.data.scan_duration_seconds}s)`
            : `Found ${count} finding${count !== 1 ? "s" : ""} in ${res.data.scan_duration_seconds}s`
        );
      }
    },
    onError: (err: { response?: { data?: { detail?: string } } }) => {
      toast.error(err.response?.data?.detail || "IAM analysis failed");
    },
  });

  const detected = profiles?.detected_profiles ?? [];
  const saved = profiles?.saved_credentials ?? [];
  const canAnalyze = !!(profileName || credentialId) && !analyzeMutation.isPending;

  const findings = analyzeData?.findings ?? [];
  const criticalCount = findings.filter((f) => f.severity === "critical").length;
  const highCount = findings.filter((f) => f.severity === "high").length;
  const neverUsedCount = findings.filter((f) => f.role_last_used_days_ago === null).length;

  const filteredFindings =
    severityFilter === "all" ? findings : findings.filter((f) => f.severity === severityFilter);

  const severityCounts = {
    all: findings.length,
    critical: criticalCount,
    high: highCount,
    medium: findings.filter((f) => f.severity === "medium").length,
    info: findings.filter((f) => f.severity === "info").length,
  };

  return (
    <PageLayout>
      {/* Header */}
      <div className="page-header">
        <div>
          <h1 className="page-title">IAM Analyzer</h1>
          <p className="page-subtitle">
            Detect overpermissive roles cross-referenced with actual service usage
          </p>
        </div>
      </div>

      {/* Controls */}
      <div className="card mb-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-4">
          <FormField label="AWS Profile" hint="Auto-detected from ~/.aws">
            <select
              className="input"
              value={profileName}
              onChange={(e) => { setProfileName(e.target.value); setCredentialId(""); }}
            >
              <option value="">— select profile —</option>
              {detected.map((p) => (
                <option key={p.profile_name} value={p.profile_name}>
                  {p.profile_name}
                </option>
              ))}
            </select>
          </FormField>

          <FormField label="Saved Credential">
            <select
              className="input"
              value={credentialId}
              onChange={(e) => { setCredentialId(e.target.value ? Number(e.target.value) : ""); setProfileName(""); }}
            >
              <option value="">— or use saved cred —</option>
              {saved.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.profile_name}
                </option>
              ))}
            </select>
          </FormField>

          <FormField label="Unused threshold (days)" hint="Flag grants idle longer than this">
            <input
              type="number"
              className="input"
              min={1}
              max={365}
              value={unusedDays}
              onChange={(e) => setUnusedDays(Number(e.target.value))}
            />
          </FormField>

          <FormField label="Max roles to scan">
            <input
              type="number"
              className="input"
              min={1}
              max={200}
              value={maxRoles}
              onChange={(e) => setMaxRoles(Number(e.target.value))}
            />
          </FormField>
        </div>

        <div className="flex items-center justify-between">
          <p className="text-xs text-dark-500 flex items-center gap-1.5">
            <Lock className="w-3.5 h-3.5" />
            IAM is a global service — region is used only for credential resolution
          </p>
          <button
            onClick={() => analyzeMutation.mutate()}
            disabled={!canAnalyze}
            className="btn-primary flex items-center gap-2 text-sm"
          >
            {analyzeMutation.isPending ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" /> Analyzing…
              </>
            ) : (
              <>
                <ShieldAlert className="w-4 h-4" /> Analyze
              </>
            )}
          </button>
        </div>
      </div>

      {/* Summary stat cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-6">
        <StatCard
          label="Roles Analyzed"
          value={analyzeData ? analyzeData.total_roles_analyzed : "—"}
          icon={Shield}
          tone="neutral"
          loading={analyzeMutation.isPending}
        />
        <StatCard
          label="Critical"
          value={analyzeData ? criticalCount : "—"}
          icon={ShieldAlert}
          tone="danger"
          loading={analyzeMutation.isPending}
          hint="Wildcard or IAM admin"
        />
        <StatCard
          label="High"
          value={analyzeData ? highCount : "—"}
          icon={AlertTriangle}
          tone="warning"
          loading={analyzeMutation.isPending}
          hint="Full service access unused"
        />
        <StatCard
          label="Never-Used Roles"
          value={analyzeData ? neverUsedCount : "—"}
          icon={Clock}
          tone="info"
          loading={analyzeMutation.isPending}
          hint="Role never assumed"
        />
      </div>

      {/* Content */}
      {!analyzeData && !analyzeMutation.isPending ? (
        <EmptyState
          icon={ShieldCheck}
          title="No IAM analysis yet"
          description="Select an AWS profile above and click Analyze to scan for overpermissive roles."
        />
      ) : analyzeMutation.isPending ? (
        <div className="space-y-3">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-20 bg-dark-800/40 rounded-2xl animate-pulse" />
          ))}
        </div>
      ) : findings.length === 0 ? (
        <EmptyState
          icon={ShieldCheck}
          title="No overpermissive roles found"
          description={`All ${analyzeData?.total_roles_analyzed ?? 0} analyzed roles appear appropriately scoped for the ${unusedDays}-day threshold.`}
        />
      ) : (
        <>
          {/* Severity filter pills */}
          <div className="flex items-center gap-2 mb-4 flex-wrap">
            {(["all", "critical", "high", "medium", "info"] as SeverityFilter[]).map((sev) => (
              <FilterPill
                key={sev}
                label={sev === "all" ? "All" : sev.charAt(0).toUpperCase() + sev.slice(1)}
                active={severityFilter === sev}
                onClick={() => setSeverityFilter(sev)}
                count={severityCounts[sev]}
              />
            ))}
          </div>

          {/* Findings list */}
          <div className="space-y-2.5">
            {filteredFindings.map((finding) => (
              <div
                key={finding.role_arn}
                className="card p-0 overflow-hidden cursor-pointer hover:border-dark-600/60 transition-colors group"
                onClick={() => setSelectedFinding(finding)}
              >
                <div className="flex items-stretch">
                  <div className={`w-1 flex-shrink-0 ${severityBarClass(finding.severity)}`} />
                  <div className="flex-1 flex items-center justify-between gap-4 px-4 py-4">
                    <div className="flex items-center gap-4 min-w-0">
                      {/* Icon */}
                      <div
                        className={`w-11 h-11 rounded-xl flex items-center justify-center flex-shrink-0 ${
                          finding.severity === "critical"
                            ? "bg-danger/10 border border-danger/20"
                            : finding.severity === "high"
                            ? "bg-corange/10 border border-corange/20"
                            : finding.severity === "medium"
                            ? "bg-warning/10 border border-warning/20"
                            : "bg-info/10 border border-info/20"
                        }`}
                      >
                        <ShieldAlert
                          className={`w-5 h-5 ${severityTextClass(finding.severity)}`}
                        />
                      </div>

                      {/* Info */}
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <p className="text-sm font-semibold text-dark-100">{finding.role_name}</p>
                          <span className={severityBadgeClass(finding.severity)}>
                            {finding.severity}
                          </span>
                          {finding.role_last_used_days_ago === null ? (
                            <span className="badge badge-red text-[10px]">Never Used</span>
                          ) : (
                            <span className="badge badge-gray text-[10px]">
                              {finding.role_last_used_days_ago}d ago
                            </span>
                          )}
                        </div>
                        <p className="text-xs font-mono text-dark-500 mt-0.5 truncate max-w-[420px]">
                          {finding.role_arn}
                        </p>
                        <div className="flex items-center gap-2 mt-1 flex-wrap">
                          {finding.unused_services.slice(0, 4).map((s) => (
                            <code
                              key={s.service}
                              className="text-[10px] font-mono bg-dark-800/60 border border-dark-700/40 rounded px-1.5 py-0.5 text-dark-400"
                            >
                              {s.permission_scope}
                            </code>
                          ))}
                          {finding.unused_services.length > 4 && (
                            <span className="text-[10px] text-dark-600">
                              +{finding.unused_services.length - 4} more
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Right side */}
                    <div className="flex items-center gap-3 flex-shrink-0">
                      <div className="text-right">
                        <p className="text-lg font-bold text-dark-100">
                          {finding.unused_services.length}
                        </p>
                        <p className="text-[10px] text-dark-500">unused grants</p>
                      </div>
                      <ChevronRight className="w-4 h-4 text-dark-600 group-hover:text-dark-400 transition-colors" />
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Scan metadata */}
          {analyzeData && (
            <p className="text-xs text-dark-600 mt-4 text-right">
              Scanned {analyzeData.total_roles_analyzed} roles in {analyzeData.scan_duration_seconds}s
            </p>
          )}
        </>
      )}

      <FindingDrawer
        finding={selectedFinding}
        unusedDays={unusedDays}
        onClose={() => setSelectedFinding(null)}
      />
    </PageLayout>
  );
}
