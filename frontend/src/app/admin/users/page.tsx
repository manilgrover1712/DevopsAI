"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { usersApi } from "@/lib/api";
import { useRequireAuth } from "@/hooks/useRequireAuth";
import { PageLayout } from "@/components/PageLayout";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { Users, Plus, Loader2, Shield, Eye, X, Trash2, CheckSquare, KeyRound } from "lucide-react";
import toast from "react-hot-toast";
import { FEATURES, FEATURE_LABELS, type Feature } from "@/lib/permissions";
import { UserCardsSkeleton } from "@/components/LoadingSkeleton";
import { EmptyState } from "@/components/EmptyState";
import { FormField } from "@/components/ui/FormField";

type Role = "admin" | "viewer";

interface AdminUser {
  id: number;
  email: string;
  username: string;
  full_name: string | null;
  role: string;
  permissions: string[];
  created_at: string;
}

export default function AdminUsersPage() {
  const router = useRouter();
  const user = useRequireAuth();
  const queryClient = useQueryClient();

  const [showCreate, setShowCreate] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<AdminUser | null>(null);
  // Track pending permission saves per user id
  const [pendingPerms, setPendingPerms] = useState<Record<number, string[]>>({});
  // Track password reset per user id: { userId → new password draft }
  const [passwordDrafts, setPasswordDrafts] = useState<Record<number, string>>({});
  const [showPasswordFor, setShowPasswordFor] = useState<number | null>(null);

  const [form, setForm] = useState({
    email: "",
    username: "",
    password: "",
    full_name: "",
    role: "viewer" as Role,
    permissions: [] as string[],
  });

  useEffect(() => {
    if (user && user.role !== "admin") {
      router.replace("/dashboard");
    }
  }, [user, router]);

  const { data: users, isLoading } = useQuery<AdminUser[]>({
    queryKey: ["adminUsers"],
    queryFn: () => usersApi.list().then((r) => r.data),
    enabled: !!user && user.role === "admin",
  });

  const createMutation = useMutation({
    mutationFn: () =>
      usersApi.create({
        email: form.email.trim(),
        username: form.username.trim(),
        password: form.password,
        full_name: form.full_name.trim() || undefined,
        role: form.role,
        permissions: form.permissions,
      }),
    onSuccess: () => {
      toast.success("User created");
      setShowCreate(false);
      setForm({ email: "", username: "", password: "", full_name: "", role: "viewer", permissions: [] });
      queryClient.invalidateQueries({ queryKey: ["adminUsers"] });
    },
    onError: (err: { response?: { data?: { detail?: string } } }) =>
      toast.error(err.response?.data?.detail || "Failed to create user"),
  });

  const updateMutation = useMutation({
    mutationFn: (payload: { id: number; role?: Role; permissions?: string[] }) =>
      usersApi.update(payload.id, { role: payload.role, permissions: payload.permissions }),
    onSuccess: () => {
      toast.success("Access updated");
      queryClient.invalidateQueries({ queryKey: ["adminUsers"] });
    },
    onError: (err: { response?: { data?: { detail?: string } } }) =>
      toast.error(err.response?.data?.detail || "Failed to update access"),
  });

  const resetPasswordMutation = useMutation({
    mutationFn: ({ id, password }: { id: number; password: string }) =>
      usersApi.update(id, { password }),
    onSuccess: (_data, { id }) => {
      toast.success("Password reset successfully");
      setShowPasswordFor(null);
      setPasswordDrafts((p) => { const n = { ...p }; delete n[id]; return n; });
    },
    onError: (err: { response?: { data?: { detail?: string } } }) =>
      toast.error(err.response?.data?.detail || "Failed to reset password"),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => usersApi.remove(id),
    onSuccess: () => {
      toast.success("User removed");
      setDeleteTarget(null);
      queryClient.invalidateQueries({ queryKey: ["adminUsers"] });
    },
    onError: (err: { response?: { data?: { detail?: string } } }) =>
      toast.error(err.response?.data?.detail || "Failed to remove user"),
  });

  // Get working permissions for a user (draft from pendingPerms, or loaded from server)
  const getPerms = (u: AdminUser) => pendingPerms[u.id] ?? u.permissions ?? [];

  const togglePerm = (u: AdminUser, feature: Feature) => {
    const current = getPerms(u);
    const next = current.includes(feature)
      ? current.filter((f) => f !== feature)
      : [...current, feature];
    setPendingPerms((p) => ({ ...p, [u.id]: next }));
  };

  const savePerms = (u: AdminUser) => {
    const perms = getPerms(u);
    updateMutation.mutate(
      { id: u.id, permissions: perms },
      {
        onSuccess: () => {
          setPendingPerms((p) => {
            const next = { ...p };
            delete next[u.id];
            return next;
          });
        },
      }
    );
  };

  const toggleFormPerm = (feature: Feature) => {
    setForm((f) => ({
      ...f,
      permissions: f.permissions.includes(feature)
        ? f.permissions.filter((p) => p !== feature)
        : [...f.permissions, feature],
    }));
  };

  if (!user || user.role !== "admin") {
    return (
      <PageLayout>
        <p className="text-dark-400 text-sm">Checking access…</p>
      </PageLayout>
    );
  }

  return (
    <PageLayout>
        <div className="page-header flex items-center justify-between">
          <div>
            <h1 className="page-title flex items-center gap-2">
              <Users className="w-7 h-7 text-primary-400" /> Users & Permissions
            </h1>
            <p className="page-subtitle">Create accounts, assign roles, and control per-feature access</p>
          </div>
          <button type="button" onClick={() => setShowCreate(true)} className="btn-primary flex items-center gap-2 text-sm">
            <Plus className="w-4 h-4" /> New user
          </button>
        </div>

        {/* Create user modal */}
        {showCreate && (
          <div className="modal-overlay" onClick={() => setShowCreate(false)}>
            <div className="card w-full max-w-lg" onClick={(e) => e.stopPropagation()}>
              <div className="flex items-center justify-between mb-6">
                <h2 className="section-title">Create user</h2>
                <button type="button" onClick={() => setShowCreate(false)} className="text-dark-400 hover:text-dark-100 p-1">
                  <X className="w-5 h-5" />
                </button>
              </div>
              <div className="space-y-4">
                <FormField label="Email" required>
                  <input type="email" className="input" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} required />
                </FormField>
                <FormField label="Username" required>
                  <input className="input" value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value })} required />
                </FormField>
                <FormField label="Full name">
                  <input className="input" value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} />
                </FormField>
                <FormField label="Password" required hint="At least 8 characters">
                  <input
                    type="password" className="input" value={form.password}
                    onChange={(e) => setForm({ ...form, password: e.target.value })} minLength={8} required
                  />
                </FormField>
                <FormField label="Role">
                  <select className="input" value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value as Role })}>
                    <option value="viewer">Viewer — access controlled by features below</option>
                    <option value="admin">Admin — full access to everything</option>
                  </select>
                </FormField>
                {form.role === "viewer" && (
                  <div>
                    <label className="block text-xs font-medium text-dark-300 mb-2">Feature Access</label>
                    <div className="grid grid-cols-2 gap-2">
                      {FEATURES.map((feature) => (
                        <label
                          key={feature}
                          className="flex items-center gap-2.5 p-2.5 rounded-lg bg-dark-900/50 border border-dark-700/40 cursor-pointer hover:border-dark-600 select-none"
                        >
                          <input
                            type="checkbox"
                            checked={form.permissions.includes(feature)}
                            onChange={() => toggleFormPerm(feature)}
                            className="accent-primary-500 w-4 h-4"
                          />
                          <span className="text-sm text-dark-200">{FEATURE_LABELS[feature]}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => createMutation.mutate()}
                  disabled={!form.email.trim() || !form.username.trim() || form.password.length < 8 || createMutation.isPending}
                  className="btn-primary w-full flex items-center justify-center gap-2"
                >
                  {createMutation.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
                  {createMutation.isPending ? "Creating…" : "Create user"}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* User list */}
        <div className="space-y-4">
          {isLoading ? (
            <UserCardsSkeleton rows={3} />
          ) : !users?.length ? (
            <div className="card">
              <EmptyState icon={Users} title="No users yet" description="Create the first account with the New user button." />
            </div>
          ) : (
            users.map((u) => {
              const isAdminUser = u.role === "admin";
              const isSelf = u.id === user.id;
              const workingPerms = getPerms(u);
              const isDirty = !!pendingPerms[u.id];
              const isSaving = updateMutation.isPending && (updateMutation.variables as {id:number})?.id === u.id;

              return (
                <div key={u.id} className="card !p-5">
                  {/* User header row */}
                  <div className="flex items-start justify-between gap-4 mb-4">
                    <div>
                      <div className="flex items-center gap-2">
                        <p className="text-sm font-semibold text-dark-100">{u.email}</p>
                        {isSelf && <span className="badge badge-blue text-[10px]">you</span>}
                      </div>
                      <p className="text-xs text-dark-500 mt-0.5">@{u.username}{u.full_name ? ` · ${u.full_name}` : ""}</p>
                    </div>
                    <div className="flex items-center gap-2 flex-shrink-0">
                      {/* Role selector */}
                      {isSelf ? (
                        <span className={`badge flex items-center gap-1 ${isAdminUser ? "badge-orange" : "badge-gray"}`}>
                          {isAdminUser ? <Shield className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                          {u.role}
                        </span>
                      ) : (
                        <select
                          className="input !py-1.5 !px-3 text-sm w-32"
                          value={u.role as Role}
                          disabled={isSaving}
                          onChange={(e) => updateMutation.mutate({ id: u.id, role: e.target.value as Role })}
                          title="Change role"
                        >
                          <option value="viewer">Viewer</option>
                          <option value="admin">Admin</option>
                        </select>
                      )}
                      <button
                        type="button"
                        className="btn-secondary !px-2.5 !py-1.5 text-sm border-danger/25 text-danger hover:bg-danger/10 hover:border-danger/40 disabled:opacity-40"
                        onClick={() => setDeleteTarget(u)}
                        disabled={isSelf}
                        title={isSelf ? "You cannot delete your own account" : "Remove user"}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {/* Feature permissions */}
                  <div>
                    <p className="text-[10px] uppercase tracking-wider text-dark-500 font-medium mb-2 flex items-center gap-1.5">
                      <CheckSquare className="w-3.5 h-3.5" /> Feature Access
                      {isAdminUser && <span className="ml-1 text-warning/80">(admin has all features)</span>}
                    </p>
                    <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                      {FEATURES.map((feature) => {
                        const checked = isAdminUser || workingPerms.includes(feature);
                        return (
                          <label
                            key={feature}
                            className={`flex flex-col items-center gap-1.5 p-2.5 rounded-lg border text-center cursor-pointer select-none transition-all ${
                              isAdminUser
                                ? "bg-warning/5 border-warning/15 opacity-60 cursor-default"
                                : checked
                                ? "bg-primary-600/10 border-primary-500/30 hover:border-primary-500/50"
                                : "bg-dark-900/40 border-dark-700/30 hover:border-dark-600/50"
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              disabled={isAdminUser || isSelf}
                              onChange={() => !isAdminUser && !isSelf && togglePerm(u, feature)}
                              className="accent-primary-500 w-3.5 h-3.5"
                            />
                            <span className={`text-xs font-medium leading-tight ${checked && !isAdminUser ? "text-primary-300" : "text-dark-400"}`}>
                              {FEATURE_LABELS[feature]}
                            </span>
                          </label>
                        );
                      })}
                    </div>

                    {isDirty && !isSelf && (
                      <div className="mt-3 flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => savePerms(u)}
                          disabled={isSaving}
                          className="btn-primary text-xs !py-1.5 !px-3 flex items-center gap-1.5"
                        >
                          {isSaving ? <Loader2 className="w-3 h-3 animate-spin" /> : null}
                          {isSaving ? "Saving…" : "Save permissions"}
                        </button>
                        <button
                          type="button"
                          onClick={() => setPendingPerms((p) => { const n = {...p}; delete n[u.id]; return n; })}
                          disabled={isSaving}
                          className="btn-secondary text-xs !py-1.5 !px-3"
                        >
                          Discard
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Password reset section */}
                  <div className="mt-3 pt-3 border-t border-dark-700/40">
                    {showPasswordFor === u.id ? (
                      <div className="flex items-center gap-2">
                        <input
                          type="password"
                          placeholder="New password (min 8 chars)"
                          className="input !py-1.5 text-sm flex-1"
                          value={passwordDrafts[u.id] ?? ""}
                          onChange={(e) => setPasswordDrafts((p) => ({ ...p, [u.id]: e.target.value }))}
                          autoFocus
                          onKeyDown={(e) => {
                            if (e.key === "Enter" && (passwordDrafts[u.id]?.length ?? 0) >= 8) {
                              resetPasswordMutation.mutate({ id: u.id, password: passwordDrafts[u.id] });
                            }
                            if (e.key === "Escape") setShowPasswordFor(null);
                          }}
                        />
                        <button
                          type="button"
                          onClick={() => resetPasswordMutation.mutate({ id: u.id, password: passwordDrafts[u.id] ?? "" })}
                          disabled={
                            (passwordDrafts[u.id]?.length ?? 0) < 8 ||
                            (resetPasswordMutation.isPending && (resetPasswordMutation.variables as {id:number})?.id === u.id)
                          }
                          className="btn-primary text-xs !py-1.5 !px-3 flex items-center gap-1.5"
                        >
                          {resetPasswordMutation.isPending && (resetPasswordMutation.variables as {id:number})?.id === u.id
                            ? <Loader2 className="w-3 h-3 animate-spin" />
                            : null}
                          Set
                        </button>
                        <button
                          type="button"
                          onClick={() => setShowPasswordFor(null)}
                          className="btn-secondary text-xs !py-1.5 !px-3"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setShowPasswordFor(u.id)}
                        className="flex items-center gap-1.5 text-xs text-dark-500 hover:text-primary-400 transition-colors"
                      >
                        <KeyRound className="w-3.5 h-3.5" /> Reset password
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>

      <ConfirmDialog
        open={!!deleteTarget}
        destructive
        title="Remove user?"
        message={deleteTarget ? (
          <span>Remove <span className="font-medium text-dark-100">{deleteTarget.email}</span>? Their chat history, AWS credentials, and cost reports will be permanently deleted.</span>
        ) : null}
        confirmLabel="Remove"
        loading={deleteMutation.isPending}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) deleteMutation.mutate(deleteTarget.id);
        }}
      />
    </PageLayout>
  );
}
