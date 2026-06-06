"use client";


import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { awsApi, AwsProfilesResponse, AwsSavedCredential } from "@/lib/api";
import { useRequireFeature } from "@/hooks/useRequireFeature";
import { AWS_COMMON_REGIONS } from "@/lib/awsRegions";
import { PageLayout } from "@/components/PageLayout";
import { LoadingSpinner } from "@/components/LoadingSkeleton";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { Cloud, Plus, CheckCircle, XCircle, Loader2, Trash2, Wifi, Eye, EyeOff, RefreshCw } from "lucide-react";
import toast from "react-hot-toast";

interface TestResult { success: boolean; account_id?: string; arn?: string; error?: string }

export default function AwsPage() {
  const user = useRequireFeature("aws");
  const queryClient = useQueryClient();
  const [showAddForm, setShowAddForm] = useState(false);
  const [showSecret, setShowSecret] = useState(false);
  const [testResults, setTestResults] = useState<Record<string, TestResult>>({});
  const [testingProfile, setTestingProfile] = useState<string | null>(null);
  const [form, setForm] = useState({ profile_name: "", aws_access_key_id: "", aws_secret_access_key: "", aws_session_token: "", region: "us-east-1" });
  const [manualTestResult, setManualTestResult] = useState<TestResult | null>(null);
  const [manualTesting, setManualTesting] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<AwsSavedCredential | null>(null);

  const { data: profiles, isLoading } = useQuery<AwsProfilesResponse>({
    queryKey: ["awsProfiles"], queryFn: () => awsApi.getProfiles().then((r) => r.data), enabled: !!user,
  });

  const saveMutation = useMutation({
    mutationFn: () => {
      const { aws_session_token, ...rest } = form;
      return awsApi.saveCredentials(aws_session_token ? { ...rest, aws_session_token } : rest);
    },
    onSuccess: () => { toast.success("Saved"); setShowAddForm(false); setForm({ profile_name: "", aws_access_key_id: "", aws_secret_access_key: "", aws_session_token: "", region: "us-east-1" }); setManualTestResult(null); queryClient.invalidateQueries({ queryKey: ["awsProfiles"] }); },
    onError: () => toast.error("Failed"),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => awsApi.deleteCredential(id),
    onSuccess: () => { toast.success("Deleted"); queryClient.invalidateQueries({ queryKey: ["awsProfiles"] }); },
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

  const handleTestManual = async () => {
    if (!form.aws_access_key_id || !form.aws_secret_access_key) return;
    setManualTesting(true); setManualTestResult(null);
    try {
      const { data } = await awsApi.testConnection({ aws_access_key_id: form.aws_access_key_id, aws_secret_access_key: form.aws_secret_access_key, aws_session_token: form.aws_session_token || undefined, region: form.region });
      setManualTestResult(data);
      data.success ? toast.success(`Connected — ${data.account_id}`) : toast.error(data.error || "Failed");
    } catch (err: unknown) {
      const ax = err as { response?: { status?: number; data?: { detail?: string } } };
      toast.error(ax.response?.data?.detail || "Test failed");
    } finally { setManualTesting(false); }
  };

  const isAdmin = user?.role === "admin";

  return (
    <PageLayout>
        <div className="page-header flex items-center justify-between">
          <div><h1 className="page-title">AWS Configuration</h1><p className="page-subtitle">Manage credentials and test connections</p></div>
          {isAdmin ? (
            <button type="button" onClick={() => setShowAddForm(!showAddForm)} className="btn-primary flex items-center gap-2 text-sm"><Plus className="w-4 h-4" /> Add Credentials</button>
          ) : (
            <p className="text-xs text-dark-500 max-w-xs text-right">Only administrators can add or remove saved AWS keys. You can still use detected profiles and run scans if your environment provides them.</p>
          )}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="card">
            <h2 className="section-title mb-1"><RefreshCw className="w-5 h-5 text-primary-400" /> Auto-Detected Profiles</h2>
            <p className="text-xs text-dark-500 mb-4">From ~/.aws/credentials and ~/.aws/config</p>
            {isLoading ? <LoadingSpinner label="Scanning profiles…" />
            : !profiles?.detected_profiles?.length ? (
              <div className="empty-state !py-8"><Cloud className="empty-icon !w-10 !h-10" /><p className="empty-text">No profiles detected</p><p className="empty-hint">Configure ~/.aws/credentials or add manually</p></div>
            ) : (
              <div className="space-y-2">
                {profiles.detected_profiles.map((p) => {
                  const result = testResults[p.profile_name];
                  return (
                    <div key={p.profile_name} className="bg-dark-900/50 border border-dark-700/30 rounded-xl p-4">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-3">
                          <Cloud className="w-5 h-5 text-corange" />
                        <div><p className="text-sm font-medium text-dark-100">{p.profile_name}</p><p className="text-xs text-dark-500">Region: {p.region || "not set"}</p></div>
                        </div>
                        <button onClick={() => handleTestProfile(p.profile_name)} disabled={testingProfile === p.profile_name} className="btn-secondary !px-3 !py-1.5 text-xs flex items-center gap-1.5">
                          {testingProfile === p.profile_name ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Wifi className="w-3.5 h-3.5" />} Test
                        </button>
                      </div>
                      {result && (
                        <div className={`mt-3 p-3 rounded-lg text-xs ${result.success ? "bg-success/10 border border-success/20" : "bg-danger/10 border border-danger/20"}`}>
                          {result.success ? (
                            <div className="flex items-start gap-2"><CheckCircle className="w-4 h-4 text-success mt-0.5" /><div><p className="text-success font-medium">Connected</p><p className="text-success/60 mt-0.5">Account: {result.account_id}</p></div></div>
                          ) : (
                            <div className="flex items-start gap-2"><XCircle className="w-4 h-4 text-danger mt-0.5" /><div><p className="text-danger font-medium">Failed</p><p className="text-danger/60 mt-0.5">{result.error}</p></div></div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="card">
            <h2 className="section-title mb-4"><Cloud className="w-5 h-5 text-info" /> Saved Credentials</h2>
            {!profiles?.saved_credentials?.length ? (
              <div className="empty-state !py-8"><Cloud className="empty-icon !w-10 !h-10" /><p className="empty-text">No saved credentials</p><p className="empty-hint">{isAdmin ? "Click &quot;Add Credentials&quot; to add AWS keys" : "Ask an administrator to configure saved credentials if needed."}</p></div>
            ) : (
              <div className="space-y-2">
                {profiles.saved_credentials.map((c) => (
                  <div key={c.id} className="bg-dark-900/50 border border-dark-700/30 rounded-xl p-4 flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div className={`w-2.5 h-2.5 rounded-full ${c.is_verified ? "bg-success" : "bg-dark-500"}`} />
                      <div>
                        <p className="text-sm font-medium text-dark-100">{c.profile_name}</p>
                        <p className="text-xs text-dark-500">{c.aws_access_key_id.substring(0, 8)}•••• · {c.region}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className={`badge ${c.is_verified ? "badge-green" : "badge-gray"}`}>{c.is_verified ? "Verified" : "Unverified"}</span>
                      {isAdmin && (
                        <button type="button" onClick={() => setDeleteTarget(c)} className="text-dark-500 hover:text-danger transition-colors"><Trash2 className="w-4 h-4" /></button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {showAddForm && isAdmin && (
          <div className="card mt-6">
            <h2 className="section-title mb-4"><Plus className="w-5 h-5 text-primary-400" /> Add AWS Credentials</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div><label className="block text-[10px] uppercase tracking-wider text-dark-500 font-medium mb-1.5">Profile Name</label><input className="input" placeholder="e.g. production" value={form.profile_name} onChange={(e) => setForm({ ...form, profile_name: e.target.value })} /></div>
              <div><label className="block text-[10px] uppercase tracking-wider text-dark-500 font-medium mb-1.5">Region</label><select className="input" value={form.region} onChange={(e) => setForm({ ...form, region: e.target.value })}>{AWS_COMMON_REGIONS.map((r) => <option key={r.code} value={r.code}>{r.code} — {r.label}</option>)}</select></div>
              <div><label className="block text-[10px] uppercase tracking-wider text-dark-500 font-medium mb-1.5">Access Key ID</label><input className="input font-mono text-sm" placeholder="AKIA..." value={form.aws_access_key_id} onChange={(e) => setForm({ ...form, aws_access_key_id: e.target.value })} /></div>
              <div>
                <label className="block text-[10px] uppercase tracking-wider text-dark-500 font-medium mb-1.5">Secret Access Key</label>
                <div className="relative">
                  <input type={showSecret ? "text" : "password"} className="input font-mono text-sm pr-10" placeholder="••••••••" value={form.aws_secret_access_key} onChange={(e) => setForm({ ...form, aws_secret_access_key: e.target.value })} />
                  <button type="button" onClick={() => setShowSecret(!showSecret)} className="absolute right-3 top-1/2 -translate-y-1/2 text-dark-500 hover:text-dark-300">{showSecret ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}</button>
                </div>
              </div>
              <div className="md:col-span-2"><label className="block text-[10px] uppercase tracking-wider text-dark-500 font-medium mb-1.5">Session Token (optional)</label><input className="input font-mono text-sm" placeholder="Optional" value={form.aws_session_token} onChange={(e) => setForm({ ...form, aws_session_token: e.target.value })} /></div>
            </div>
            {manualTestResult && (
              <div className={`mt-4 p-4 rounded-xl text-sm ${manualTestResult.success ? "bg-success/10 border border-success/20" : "bg-danger/10 border border-danger/20"}`}>
                {manualTestResult.success ? (
                  <div className="flex items-start gap-3"><CheckCircle className="w-5 h-5 text-success mt-0.5" /><div><p className="text-success font-medium">Connected</p><p className="text-success/60 text-xs mt-1">Account: {manualTestResult.account_id} · ARN: {manualTestResult.arn}</p></div></div>
                ) : (
                  <div className="flex items-start gap-3"><XCircle className="w-5 h-5 text-danger mt-0.5" /><div><p className="text-danger font-medium">Failed</p><p className="text-danger/60 text-xs mt-1">{manualTestResult.error}</p></div></div>
                )}
              </div>
            )}
            <div className="flex gap-3 mt-4">
              <button onClick={handleTestManual} disabled={manualTesting || !form.aws_access_key_id || !form.aws_secret_access_key} className="btn-secondary flex items-center gap-2 text-sm">
                {manualTesting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Wifi className="w-4 h-4" />} {manualTesting ? "Testing..." : "Test Connection"}
              </button>
              <button onClick={() => saveMutation.mutate()} disabled={!form.profile_name || !form.aws_access_key_id || !form.aws_secret_access_key || saveMutation.isPending} className="btn-primary flex items-center gap-2 text-sm">
                {saveMutation.isPending ? "Saving..." : "Save Credentials"}
              </button>
              <button onClick={() => { setShowAddForm(false); setManualTestResult(null); }} className="btn-secondary text-sm">Cancel</button>
            </div>
          </div>
        )}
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
