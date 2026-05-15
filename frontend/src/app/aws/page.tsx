"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { awsApi } from "@/lib/api";
import { useAuthStore } from "@/stores/auth";
import Sidebar from "@/components/Sidebar";
import { Cloud, Plus, CheckCircle, XCircle, Loader2, Trash2, Wifi, Eye, EyeOff, RefreshCw } from "lucide-react";
import toast from "react-hot-toast";

interface TestResult { success: boolean; account_id?: string; arn?: string; error?: string }

export default function AwsPage() {
  const router = useRouter();
  const { fetchUser, user } = useAuthStore();
  const queryClient = useQueryClient();
  const [showAddForm, setShowAddForm] = useState(false);
  const [showSecret, setShowSecret] = useState(false);
  const [testResults, setTestResults] = useState<Record<string, TestResult>>({});
  const [testingProfile, setTestingProfile] = useState<string | null>(null);
  const [form, setForm] = useState({ profile_name: "", aws_access_key_id: "", aws_secret_access_key: "", aws_session_token: "", region: "us-east-1" });
  const [manualTestResult, setManualTestResult] = useState<TestResult | null>(null);
  const [manualTesting, setManualTesting] = useState(false);

  useEffect(() => {
    if (!localStorage.getItem("token")) { router.push("/login"); return; }
    fetchUser();
  }, [fetchUser, router]);

  const { data: profiles, isLoading } = useQuery({
    queryKey: ["awsProfiles"], queryFn: () => awsApi.getProfiles().then((r) => r.data), enabled: !!user,
  });

  const saveMutation = useMutation({
    mutationFn: () => { const d: any = { ...form }; if (!d.aws_session_token) delete d.aws_session_token; return awsApi.saveCredentials(d); },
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
    } catch { toast.error("Test failed"); }
    finally { setManualTesting(false); }
  };

  const regions = ["us-east-1","us-east-2","us-west-1","us-west-2","eu-west-1","eu-west-2","eu-central-1","ap-south-1","ap-southeast-1","ap-southeast-2","ap-northeast-1","sa-east-1","ca-central-1"];

  return (
    <div className="flex">
      <Sidebar />
      <main className="ml-64 flex-1 p-8 min-h-screen">
        <div className="page-header flex items-center justify-between">
          <div><h1 className="page-title">AWS Configuration</h1><p className="page-subtitle">Manage credentials and test connections</p></div>
          <button onClick={() => setShowAddForm(!showAddForm)} className="btn-primary flex items-center gap-2 text-sm"><Plus className="w-4 h-4" /> Add Credentials</button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="card">
            <h2 className="section-title mb-1"><RefreshCw className="w-5 h-5 text-primary-400" /> Auto-Detected Profiles</h2>
            <p className="text-xs text-dark-500 mb-4">From ~/.aws/credentials and ~/.aws/config</p>
            {isLoading ? <div className="text-center py-8 text-dark-400 text-sm">Scanning...</div>
            : !profiles?.detected_profiles?.length ? (
              <div className="empty-state !py-8"><Cloud className="empty-icon !w-10 !h-10" /><p className="empty-text">No profiles detected</p><p className="empty-hint">Configure ~/.aws/credentials or add manually</p></div>
            ) : (
              <div className="space-y-2">
                {profiles.detected_profiles.map((p: any) => {
                  const result = testResults[p.profile_name];
                  return (
                    <div key={p.profile_name} className="bg-dark-900/50 border border-dark-700/30 rounded-xl p-4">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-3">
                          <Cloud className="w-5 h-5 text-orange-400" />
                        <div><p className="text-sm font-medium text-dark-100">{p.profile_name}</p><p className="text-xs text-dark-500">Region: {p.region || "not set"}</p></div>
                        </div>
                        <button onClick={() => handleTestProfile(p.profile_name)} disabled={testingProfile === p.profile_name} className="btn-secondary !px-3 !py-1.5 text-xs flex items-center gap-1.5">
                          {testingProfile === p.profile_name ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Wifi className="w-3.5 h-3.5" />} Test
                        </button>
                      </div>
                      {result && (
                        <div className={`mt-3 p-3 rounded-lg text-xs ${result.success ? "bg-emerald-500/10 border border-emerald-500/20" : "bg-red-500/10 border border-red-500/20"}`}>
                          {result.success ? (
                            <div className="flex items-start gap-2"><CheckCircle className="w-4 h-4 text-emerald-400 mt-0.5" /><div><p className="text-emerald-400 font-medium">Connected</p><p className="text-emerald-300/60 mt-0.5">Account: {result.account_id}</p></div></div>
                          ) : (
                            <div className="flex items-start gap-2"><XCircle className="w-4 h-4 text-red-400 mt-0.5" /><div><p className="text-red-400 font-medium">Failed</p><p className="text-red-300/60 mt-0.5">{result.error}</p></div></div>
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
            <h2 className="section-title mb-4"><Cloud className="w-5 h-5 text-blue-400" /> Saved Credentials</h2>
            {!profiles?.saved_credentials?.length ? (
              <div className="empty-state !py-8"><Cloud className="empty-icon !w-10 !h-10" /><p className="empty-text">No saved credentials</p><p className="empty-hint">Click &quot;Add Credentials&quot; to add AWS keys</p></div>
            ) : (
              <div className="space-y-2">
                {profiles.saved_credentials.map((c: any) => (
                  <div key={c.id} className="bg-dark-900/50 border border-dark-700/30 rounded-xl p-4 flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div className={`w-2.5 h-2.5 rounded-full ${c.is_verified ? "bg-emerald-400" : "bg-dark-500"}`} />
                      <div>
                        <p className="text-sm font-medium text-dark-100">{c.profile_name}</p>
                        <p className="text-xs text-dark-500">{c.aws_access_key_id.substring(0, 8)}•••• · {c.region}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className={`badge ${c.is_verified ? "badge-green" : "badge-gray"}`}>{c.is_verified ? "Verified" : "Unverified"}</span>
                      <button onClick={() => deleteMutation.mutate(c.id)} className="text-dark-500 hover:text-red-400 transition-colors"><Trash2 className="w-4 h-4" /></button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {showAddForm && (
          <div className="card mt-6">
            <h2 className="section-title mb-4"><Plus className="w-5 h-5 text-primary-400" /> Add AWS Credentials</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div><label className="block text-[10px] uppercase tracking-wider text-dark-500 font-medium mb-1.5">Profile Name</label><input className="input" placeholder="e.g. production" value={form.profile_name} onChange={(e) => setForm({ ...form, profile_name: e.target.value })} /></div>
              <div><label className="block text-[10px] uppercase tracking-wider text-dark-500 font-medium mb-1.5">Region</label><select className="input" value={form.region} onChange={(e) => setForm({ ...form, region: e.target.value })}>{regions.map((r) => <option key={r} value={r}>{r}</option>)}</select></div>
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
              <div className={`mt-4 p-4 rounded-xl text-sm ${manualTestResult.success ? "bg-emerald-500/10 border border-emerald-500/20" : "bg-red-500/10 border border-red-500/20"}`}>
                {manualTestResult.success ? (
                  <div className="flex items-start gap-3"><CheckCircle className="w-5 h-5 text-emerald-400 mt-0.5" /><div><p className="text-emerald-400 font-medium">Connected</p><p className="text-emerald-300/60 text-xs mt-1">Account: {manualTestResult.account_id} · ARN: {manualTestResult.arn}</p></div></div>
                ) : (
                  <div className="flex items-start gap-3"><XCircle className="w-5 h-5 text-red-400 mt-0.5" /><div><p className="text-red-400 font-medium">Failed</p><p className="text-red-300/60 text-xs mt-1">{manualTestResult.error}</p></div></div>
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
      </main>
    </div>
  );
}
