"use client";

import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { awsApi, AwsProfilesResponse, AwsSavedCredential, AwsDetectedProfile } from "@/lib/api";
import { useRequireFeature } from "@/hooks/useRequireFeature";
import { AWS_COMMON_REGIONS } from "@/lib/awsRegions";
import { PageLayout } from "@/components/PageLayout";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { EmptyState } from "@/components/EmptyState";
import { FormField } from "@/components/ui/FormField";
import { Drawer } from "@/components/ui/Drawer";
import { StatCard } from "@/components/ui/StatCard";
import { FilterPill } from "@/components/ui/FilterPill";
import {
  Cloud, Plus, CheckCircle, XCircle, Loader2, Trash2,
  Wifi, Eye, EyeOff, RefreshCw, ShieldCheck, ShieldAlert,
  KeyRound, Copy, CheckCheck, Server, Globe,
} from "lucide-react";
import toast from "react-hot-toast";

interface TestResult { success: boolean; account_id?: string; arn?: string; error?: string }

type AccountFilter = "all" | "detected" | "saved";

type SelectedAccount =
  | { kind: "detected"; profile: AwsDetectedProfile }
  | { kind: "saved"; credential: AwsSavedCredential }
  | null;

// ── Profile detail drawer ──────────────────────────────────────────────────

function AccountDetailDrawer({
  account,
  testResult,
  testing,
  verifyingId,
  isAdmin,
  onTest,
  onVerify,
  onDelete,
  onClose,
}: {
  account: SelectedAccount;
  testResult?: TestResult;
  testing: boolean;
  verifyingId: number | null;
  isAdmin: boolean;
  onTest: (name: string) => void;
  onVerify: (id: number) => void;
  onDelete: (c: AwsSavedCredential) => void;
  onClose: () => void;
}) {
  const [copied, setCopied] = useState(false);

  if (!account) return null;

  const isDetected = account.kind === "detected";
  const name = isDetected ? account.profile.profile_name : account.credential.profile_name;
  const region = isDetected ? account.profile.region : account.credential.region;

  const copyText = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <Drawer
      open={!!account}
      onClose={onClose}
      title={name}
      subtitle={isDetected ? "Auto-detected profile" : "Saved credential"}
      width="md"
      footer={
        isDetected ? (
          <button
            onClick={() => onTest(name)}
            disabled={testing}
            className="btn-primary flex items-center gap-2 text-sm ml-auto"
          >
            {testing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Wifi className="w-4 h-4" />}
            {testing ? "Testing…" : "Test Connection"}
          </button>
        ) : isAdmin ? (
          <>
            <button
              onClick={() => onDelete(account.credential)}
              className="btn-secondary text-sm flex items-center gap-2 border-danger/25 text-danger hover:bg-danger/10"
            >
              <Trash2 className="w-4 h-4" /> Delete
            </button>
            <button
              onClick={() => onVerify(account.credential.id)}
              disabled={verifyingId === account.credential.id}
              className="btn-primary flex items-center gap-2 text-sm"
            >
              {verifyingId === account.credential.id ? <Loader2 className="w-4 h-4 animate-spin" /> : <ShieldCheck className="w-4 h-4" />}
              Re-verify
            </button>
          </>
        ) : null
      }
    >
      <div className="space-y-5">
        {/* Status banner */}
        {isDetected ? (
          testResult ? (
            <div className={`rounded-xl p-4 ${testResult.success ? "bg-success/10 border border-success/20" : "bg-danger/10 border border-danger/20"}`}>
              <div className="flex items-start gap-3">
                {testResult.success
                  ? <CheckCircle className="w-5 h-5 text-success mt-0.5 flex-shrink-0" />
                  : <XCircle className="w-5 h-5 text-danger mt-0.5 flex-shrink-0" />}
                <div>
                  <p className={`font-semibold text-sm ${testResult.success ? "text-success" : "text-danger"}`}>
                    {testResult.success ? "Connection successful" : "Connection failed"}
                  </p>
                  {testResult.success && testResult.account_id && (
                    <p className="text-xs font-mono text-success/70 mt-0.5">Account {testResult.account_id}</p>
                  )}
                  {testResult.error && (
                    <p className="text-xs text-danger/70 mt-0.5">{testResult.error}</p>
                  )}
                </div>
              </div>
            </div>
          ) : (
            <div className="rounded-xl p-4 bg-dark-800/50 border border-dark-700/30 text-center">
              <p className="text-xs text-dark-500">Click &ldquo;Test Connection&rdquo; to validate this profile</p>
            </div>
          )
        ) : (
          <div className={`rounded-xl p-4 ${account.credential.is_verified ? "bg-success/10 border border-success/20" : "bg-warning/10 border border-warning/20"}`}>
            <div className="flex items-center gap-3">
              {account.credential.is_verified
                ? <ShieldCheck className="w-5 h-5 text-success flex-shrink-0" />
                : <ShieldAlert className="w-5 h-5 text-warning flex-shrink-0" />}
              <p className={`font-semibold text-sm ${account.credential.is_verified ? "text-success" : "text-warning"}`}>
                {account.credential.is_verified ? "Credential verified" : "Not yet verified — click Re-verify"}
              </p>
            </div>
          </div>
        )}

        {/* Meta grid */}
        <div className="grid grid-cols-2 gap-3">
          <div className="bg-dark-900/50 border border-dark-700/30 rounded-xl p-3">
            <p className="text-[10px] uppercase tracking-wider font-medium text-dark-500 mb-1">Profile name</p>
            <p className="text-sm font-medium text-dark-100">{name}</p>
          </div>
          <div className="bg-dark-900/50 border border-dark-700/30 rounded-xl p-3">
            <p className="text-[10px] uppercase tracking-wider font-medium text-dark-500 mb-1">Region</p>
            <p className="text-sm font-mono text-dark-200">{region || "—"}</p>
          </div>
        </div>

        {/* Source / key info */}
        {isDetected ? (
          <div>
            <p className="text-[10px] uppercase tracking-wider font-medium text-dark-500 mb-1.5">Source</p>
            <div className="flex items-center gap-2 bg-dark-900/60 border border-dark-700/40 rounded-lg px-3 py-2">
              <code className="text-xs font-mono text-dark-300 flex-1">~/.aws/{account.profile.source || "credentials"}</code>
            </div>
          </div>
        ) : (
          <div>
            <p className="text-[10px] uppercase tracking-wider font-medium text-dark-500 mb-1.5">Access Key ID</p>
            <div className="flex items-center gap-2 bg-dark-900/60 border border-dark-700/40 rounded-lg px-3 py-2">
              <code className="text-sm font-mono text-primary-300 flex-1">
                {account.credential.aws_access_key_id.substring(0, 8)}••••••••••••
              </code>
              <button
                type="button"
                onClick={() => copyText(account.credential.aws_access_key_id)}
                className="text-dark-500 hover:text-dark-200 flex-shrink-0 transition-colors"
                title="Copy key prefix"
              >
                {copied ? <CheckCheck className="w-4 h-4 text-success" /> : <Copy className="w-4 h-4" />}
              </button>
            </div>
          </div>
        )}

        {/* ARN if available from test */}
        {isDetected && testResult?.success && testResult.arn && (
          <div>
            <p className="text-[10px] uppercase tracking-wider font-medium text-dark-500 mb-1.5">IAM ARN</p>
            <div className="flex items-center gap-2 bg-dark-900/60 border border-dark-700/40 rounded-lg px-3 py-2">
              <code className="text-xs font-mono text-dark-300 flex-1 break-all">{testResult.arn}</code>
              <button
                type="button"
                onClick={() => copyText(testResult.arn!)}
                className="text-dark-500 hover:text-dark-200 flex-shrink-0 transition-colors"
              >
                {copied ? <CheckCheck className="w-4 h-4 text-success" /> : <Copy className="w-4 h-4" />}
              </button>
            </div>
          </div>
        )}

        {/* Type badge */}
        <div className="flex items-center gap-2 pt-1">
          <span className={`badge ${isDetected ? "badge-gray" : "badge-blue"}`}>
            {isDetected ? "Auto-detected" : "Saved credential"}
          </span>
          {!isDetected && (
            <span className={`badge ${account.credential.is_verified ? "badge-green" : "badge-gray"}`}>
              {account.credential.is_verified ? "Verified" : "Unverified"}
            </span>
          )}
        </div>
      </div>
    </Drawer>
  );
}

// ── Main page ──────────────────────────────────────────────────────────────

export default function AwsPage() {
  const user = useRequireFeature("aws");
  const queryClient = useQueryClient();

  const [showAddDrawer, setShowAddDrawer] = useState(false);
  const [showSecret, setShowSecret] = useState(false);
  const [accountFilter, setAccountFilter] = useState<AccountFilter>("all");
  const [testResults, setTestResults] = useState<Record<string, TestResult>>({});
  const [testingProfile, setTestingProfile] = useState<string | null>(null);
  const [testingAll, setTestingAll] = useState(false);
  const [selectedAccount, setSelectedAccount] = useState<SelectedAccount>(null);
  const [form, setForm] = useState({ profile_name: "", aws_access_key_id: "", aws_secret_access_key: "", aws_session_token: "", region: "us-east-1" });
  const [manualTestResult, setManualTestResult] = useState<TestResult | null>(null);
  const [manualTesting, setManualTesting] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<AwsSavedCredential | null>(null);
  const [verifyingId, setVerifyingId] = useState<number | null>(null);

  const { data: profiles, isLoading, refetch } = useQuery<AwsProfilesResponse>({
    queryKey: ["awsProfiles"],
    queryFn: () => awsApi.getProfiles().then((r) => r.data),
    enabled: !!user,
  });

  const saveMutation = useMutation({
    mutationFn: () => {
      const { aws_session_token, ...rest } = form;
      return awsApi.saveCredentials(aws_session_token ? { ...rest, aws_session_token } : rest);
    },
    onSuccess: () => {
      toast.success("Credential saved");
      setShowAddDrawer(false);
      setForm({ profile_name: "", aws_access_key_id: "", aws_secret_access_key: "", aws_session_token: "", region: "us-east-1" });
      setManualTestResult(null);
      queryClient.invalidateQueries({ queryKey: ["awsProfiles"] });
    },
    onError: () => toast.error("Failed to save"),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => awsApi.deleteCredential(id),
    onSuccess: () => {
      toast.success("Deleted");
      setSelectedAccount(null);
      queryClient.invalidateQueries({ queryKey: ["awsProfiles"] });
    },
  });

  const verifyMutation = useMutation({
    mutationFn: (id: number) => awsApi.verifyCredential(id),
    onSuccess: () => {
      toast.success("Credential re-verified");
      queryClient.invalidateQueries({ queryKey: ["awsProfiles"] });
    },
    onError: () => toast.error("Verification failed"),
    onSettled: () => setVerifyingId(null),
  });

  const handleTestProfile = async (name: string) => {
    setTestingProfile(name);
    try {
      const { data } = await awsApi.testProfile(name);
      setTestResults((p) => ({ ...p, [name]: data }));
      data.success ? toast.success(`Connected — ${data.account_id}`) : toast.error(data.error || "Failed");
    } catch { toast.error("Test failed"); }
    finally { setTestingProfile(null); }
  };

  const handleTestAll = async () => {
    const detected = profiles?.detected_profiles ?? [];
    if (!detected.length) return;
    setTestingAll(true);
    for (const p of detected) {
      try {
        const { data } = await awsApi.testProfile(p.profile_name);
        setTestResults((prev) => ({ ...prev, [p.profile_name]: data }));
      } catch {
        setTestResults((prev) => ({ ...prev, [p.profile_name]: { success: false, error: "Request failed" } }));
      }
    }
    setTestingAll(false);
    toast.success("All profiles tested");
  };

  const handleTestManual = async () => {
    if (!form.aws_access_key_id || !form.aws_secret_access_key) return;
    setManualTesting(true); setManualTestResult(null);
    try {
      const { data } = await awsApi.testConnection({
        aws_access_key_id: form.aws_access_key_id,
        aws_secret_access_key: form.aws_secret_access_key,
        aws_session_token: form.aws_session_token || undefined,
        region: form.region,
      });
      setManualTestResult(data);
      data.success ? toast.success(`Connected — ${data.account_id}`) : toast.error(data.error || "Failed");
    } catch (err: unknown) {
      const ax = err as { response?: { data?: { detail?: string } } };
      toast.error(ax.response?.data?.detail || "Test failed");
    } finally { setManualTesting(false); }
  };

  const detected = profiles?.detected_profiles ?? [];
  const saved = profiles?.saved_credentials ?? [];
  const totalAccounts = detected.length + saved.length;
  const verifiedCount = saved.filter((c) => c.is_verified).length;

  const filteredDetected = accountFilter !== "saved" ? detected : [];
  const filteredSaved = accountFilter !== "detected" ? saved : [];

  const isAdmin = user?.role === "admin";

  // Status helpers
  const getDetectedStatus = (name: string) => {
    const r = testResults[name];
    if (!r) return "untested";
    return r.success ? "connected" : "failed";
  };

  const accentColor = {
    connected: "bg-success",
    failed: "bg-danger",
    verified: "bg-success",
    unverified: "bg-warning",
    untested: "bg-dark-700/40",
  };

  const isEmpty = totalAccounts === 0;

  return (
    <PageLayout>
      {/* Header */}
      <div className="page-header flex items-center justify-between">
        <div>
          <h1 className="page-title">AWS Configuration</h1>
          <p className="page-subtitle">Manage accounts, credentials, and connection health</p>
        </div>
        <div className="flex items-center gap-2">
          {detected.length > 0 && (
            <button
              type="button"
              onClick={handleTestAll}
              disabled={testingAll}
              className="btn-secondary flex items-center gap-2 text-sm"
            >
              {testingAll ? <Loader2 className="w-4 h-4 animate-spin" /> : <Wifi className="w-4 h-4" />}
              {testingAll ? "Testing…" : "Test All"}
            </button>
          )}
          <button
            type="button"
            onClick={() => refetch()}
            className="btn-secondary flex items-center gap-2 text-sm"
            title="Refresh profiles"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
          {isAdmin && (
            <button type="button" onClick={() => setShowAddDrawer(true)} className="btn-primary flex items-center gap-2 text-sm">
              <Plus className="w-4 h-4" /> Add Credential
            </button>
          )}
        </div>
      </div>

      {/* Summary stat cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-6">
        <StatCard label="Total Accounts" value={isLoading ? "—" : totalAccounts} icon={Server} tone="neutral" loading={isLoading} />
        <StatCard label="Verified" value={isLoading ? "—" : verifiedCount} icon={ShieldCheck} tone="success" loading={isLoading} hint={`${verifiedCount} of ${saved.length} saved`} />
        <StatCard label="Auto-Detected" value={isLoading ? "—" : detected.length} icon={Cloud} tone="warning" loading={isLoading} hint="From ~/.aws" />
        <StatCard label="Saved Credentials" value={isLoading ? "—" : saved.length} icon={KeyRound} tone="primary" loading={isLoading} hint="Encrypted at rest" />
      </div>

      {/* Filter pills + count */}
      {!isEmpty && (
        <div className="flex items-center gap-2 mb-4">
          <FilterPill label="All" active={accountFilter === "all"} onClick={() => setAccountFilter("all")} count={totalAccounts} />
          <FilterPill label="Detected" active={accountFilter === "detected"} onClick={() => setAccountFilter("detected")} icon={Cloud} count={detected.length} />
          <FilterPill label="Saved" active={accountFilter === "saved"} onClick={() => setAccountFilter("saved")} icon={KeyRound} count={saved.length} />
        </div>
      )}

      {/* Accounts list */}
      {isLoading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => <div key={i} className="h-24 bg-dark-800/40 rounded-2xl animate-pulse" />)}
        </div>
      ) : isEmpty ? (
        <EmptyState
          icon={Globe}
          title="No AWS accounts configured"
          description="Add credentials manually or configure ~/.aws/credentials to auto-detect profiles."
          action={isAdmin ? (
            <button type="button" onClick={() => setShowAddDrawer(true)} className="btn-primary text-sm flex items-center gap-2 mt-2">
              <Plus className="w-4 h-4" /> Add Credential
            </button>
          ) : undefined}
        />
      ) : (
        <div className="space-y-2.5">
          {/* Detected profiles */}
          {filteredDetected.map((p) => {
            const status = getDetectedStatus(p.profile_name);
            const result = testResults[p.profile_name];
            const isTestingThis = testingProfile === p.profile_name;
            return (
              <div
                key={`detected-${p.profile_name}`}
                className="card p-0 overflow-hidden cursor-pointer hover:border-dark-600/60 transition-colors group"
                onClick={() => setSelectedAccount({ kind: "detected", profile: p })}
              >
                <div className="flex items-stretch">
                  {/* Status accent bar */}
                  <div className={`w-1 flex-shrink-0 ${accentColor[status]}`} />

                  <div className="flex-1 flex items-center justify-between gap-4 px-4 py-4">
                    {/* Icon + info */}
                    <div className="flex items-center gap-4 min-w-0">
                      <div className="w-11 h-11 rounded-xl bg-corange/10 border border-corange/20 flex items-center justify-center flex-shrink-0">
                        <Cloud className="w-5 h-5 text-corange" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <p className="text-sm font-semibold text-dark-100">{p.profile_name}</p>
                          <span className="badge badge-gray text-[10px]">Detected</span>
                          {status === "connected" && <span className="badge badge-green text-[10px]">Connected</span>}
                          {status === "failed" && <span className="badge badge-red text-[10px]">Failed</span>}
                        </div>
                        <div className="flex items-center gap-2 mt-1 flex-wrap">
                          <span className="text-[10px] font-mono bg-dark-800/60 border border-dark-700/40 rounded px-1.5 py-0.5 text-dark-400">
                            {p.region || "region not set"}
                          </span>
                          <span className="text-xs text-dark-600">~/.aws/{p.source || "credentials"}</span>
                        </div>
                        {result?.success && result.account_id && (
                          <p className="text-xs font-mono text-success/80 mt-1">Account: {result.account_id}</p>
                        )}
                        {result?.success === false && (
                          <p className="text-xs text-danger/80 mt-1 truncate">{result.error}</p>
                        )}
                      </div>
                    </div>

                    {/* Actions */}
                    <div className="flex items-center gap-2 flex-shrink-0" onClick={(e) => e.stopPropagation()}>
                      <button
                        onClick={() => handleTestProfile(p.profile_name)}
                        disabled={isTestingThis || testingAll}
                        className="btn-secondary !px-3 !py-1.5 text-xs flex items-center gap-1.5"
                      >
                        {isTestingThis ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Wifi className="w-3.5 h-3.5" />}
                        Test
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}

          {/* Saved credentials */}
          {filteredSaved.map((c) => {
            const status = c.is_verified ? "verified" : "unverified";
            const isVerifyingThis = verifyingId === c.id;
            return (
              <div
                key={`saved-${c.id}`}
                className="card p-0 overflow-hidden cursor-pointer hover:border-dark-600/60 transition-colors group"
                onClick={() => setSelectedAccount({ kind: "saved", credential: c })}
              >
                <div className="flex items-stretch">
                  {/* Status accent bar */}
                  <div className={`w-1 flex-shrink-0 ${accentColor[status]}`} />

                  <div className="flex-1 flex items-center justify-between gap-4 px-4 py-4">
                    {/* Icon + info */}
                    <div className="flex items-center gap-4 min-w-0">
                      <div className={`w-11 h-11 rounded-xl flex items-center justify-center flex-shrink-0 ${c.is_verified ? "bg-success/10 border border-success/20" : "bg-warning/10 border border-warning/20"}`}>
                        {c.is_verified
                          ? <ShieldCheck className="w-5 h-5 text-success" />
                          : <ShieldAlert className="w-5 h-5 text-warning" />}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <p className="text-sm font-semibold text-dark-100">{c.profile_name}</p>
                          <span className="badge badge-blue text-[10px]">Saved</span>
                          <span className={`badge text-[10px] ${c.is_verified ? "badge-green" : "badge-gray"}`}>
                            {c.is_verified ? "Verified" : "Unverified"}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 mt-1 flex-wrap">
                          <span className="text-[10px] font-mono bg-dark-800/60 border border-dark-700/40 rounded px-1.5 py-0.5 text-dark-400">
                            {c.region}
                          </span>
                          <span className="text-xs font-mono text-dark-600">{c.aws_access_key_id.substring(0, 8)}••••</span>
                        </div>
                      </div>
                    </div>

                    {/* Actions */}
                    {isAdmin && (
                      <div className="flex items-center gap-1.5 flex-shrink-0" onClick={(e) => e.stopPropagation()}>
                        <button
                          type="button"
                          disabled={isVerifyingThis}
                          onClick={() => { setVerifyingId(c.id); verifyMutation.mutate(c.id); }}
                          className="btn-secondary !px-2.5 !py-1.5 text-xs flex items-center gap-1.5"
                          title="Re-verify credential"
                        >
                          {isVerifyingThis ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
                          {!isVerifyingThis && <span>Verify</span>}
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(c)}
                          className="text-dark-500 hover:text-danger transition-colors p-2 rounded-lg hover:bg-danger/10"
                          title="Delete"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })}

          {/* "Add credential" nudge at bottom for admins with no saved creds */}
          {isAdmin && accountFilter !== "detected" && saved.length === 0 && (
            <button
              type="button"
              onClick={() => setShowAddDrawer(true)}
              className="w-full card border-dashed border-dark-600/40 hover:border-primary-500/30 transition-colors flex items-center justify-center gap-2 text-sm text-dark-500 hover:text-primary-400 py-5"
            >
              <Plus className="w-4 h-4" /> Add your first credential
            </button>
          )}
        </div>
      )}

      {/* Account detail drawer */}
      <AccountDetailDrawer
        account={selectedAccount}
        testResult={selectedAccount?.kind === "detected" ? testResults[selectedAccount.profile.profile_name] : undefined}
        testing={selectedAccount?.kind === "detected" ? testingProfile === selectedAccount.profile.profile_name : false}
        verifyingId={verifyingId}
        isAdmin={isAdmin}
        onTest={handleTestProfile}
        onVerify={(id) => { setVerifyingId(id); verifyMutation.mutate(id); }}
        onDelete={(c) => { setDeleteTarget(c); setSelectedAccount(null); }}
        onClose={() => setSelectedAccount(null)}
      />

      {/* Add Credential Drawer */}
      <Drawer
        open={showAddDrawer && !!isAdmin}
        onClose={() => { setShowAddDrawer(false); setManualTestResult(null); setForm({ profile_name: "", aws_access_key_id: "", aws_secret_access_key: "", aws_session_token: "", region: "us-east-1" }); }}
        title="Add AWS Credential"
        subtitle="Keys are encrypted before storage"
        width="md"
        footer={
          <>
            <button
              onClick={handleTestManual}
              disabled={manualTesting || !form.aws_access_key_id || !form.aws_secret_access_key}
              className="btn-secondary flex items-center gap-2 text-sm"
            >
              {manualTesting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Wifi className="w-4 h-4" />}
              {manualTesting ? "Testing…" : "Test Connection"}
            </button>
            <button
              onClick={() => saveMutation.mutate()}
              disabled={!form.profile_name || !form.aws_access_key_id || !form.aws_secret_access_key || saveMutation.isPending}
              className="btn-primary flex items-center gap-2 text-sm"
            >
              {saveMutation.isPending ? "Saving…" : "Save Credential"}
            </button>
          </>
        }
      >
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField label="Profile Name" required>
              <input className="input" placeholder="e.g. production" value={form.profile_name} onChange={(e) => setForm({ ...form, profile_name: e.target.value })} />
            </FormField>
            <FormField label="Region">
              <select className="input" value={form.region} onChange={(e) => setForm({ ...form, region: e.target.value })}>
                {AWS_COMMON_REGIONS.map((r) => <option key={r.code} value={r.code}>{r.code} — {r.label}</option>)}
              </select>
            </FormField>
          </div>
          <FormField label="Access Key ID" required>
            <input className="input font-mono text-sm" placeholder="AKIA…" value={form.aws_access_key_id} onChange={(e) => setForm({ ...form, aws_access_key_id: e.target.value })} />
          </FormField>
          <FormField label="Secret Access Key" required>
            <div className="relative">
              <input
                type={showSecret ? "text" : "password"}
                className="input font-mono text-sm pr-10"
                placeholder="••••••••"
                value={form.aws_secret_access_key}
                onChange={(e) => setForm({ ...form, aws_secret_access_key: e.target.value })}
              />
              <button
                type="button"
                onClick={() => setShowSecret(!showSecret)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-dark-500 hover:text-dark-300"
              >
                {showSecret ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </FormField>
          <FormField label="Session Token" hint="Only needed for temporary STS credentials.">
            <input className="input font-mono text-sm" placeholder="Optional" value={form.aws_session_token} onChange={(e) => setForm({ ...form, aws_session_token: e.target.value })} />
          </FormField>

          {manualTestResult && (
            <div className={`p-4 rounded-xl text-sm ${manualTestResult.success ? "bg-success/10 border border-success/20" : "bg-danger/10 border border-danger/20"}`}>
              {manualTestResult.success ? (
                <div className="flex items-start gap-3">
                  <CheckCircle className="w-5 h-5 text-success mt-0.5 flex-shrink-0" />
                  <div>
                    <p className="text-success font-medium">Connected</p>
                    <p className="text-success/60 text-xs mt-1 font-mono">Account: {manualTestResult.account_id}</p>
                    {manualTestResult.arn && <p className="text-success/50 text-xs mt-0.5 font-mono break-all">{manualTestResult.arn}</p>}
                  </div>
                </div>
              ) : (
                <div className="flex items-start gap-3">
                  <XCircle className="w-5 h-5 text-danger mt-0.5 flex-shrink-0" />
                  <div>
                    <p className="text-danger font-medium">Failed</p>
                    <p className="text-danger/60 text-xs mt-1">{manualTestResult.error}</p>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </Drawer>

      <ConfirmDialog
        open={!!deleteTarget}
        destructive
        title="Delete saved credential?"
        message={deleteTarget ? <>This removes the encrypted AWS keys for <span className="font-medium text-dark-100">{deleteTarget.profile_name}</span>. This can&apos;t be undone.</> : null}
        confirmLabel="Delete"
        loading={deleteMutation.isPending}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) deleteMutation.mutate(deleteTarget.id, { onSettled: () => setDeleteTarget(null) });
        }}
      />
    </PageLayout>
  );
}
