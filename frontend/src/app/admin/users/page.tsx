"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { usersApi } from "@/lib/api";
import { useRequireAuth } from "@/hooks/useRequireAuth";
import { PageLayout } from "@/components/PageLayout";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { StatCard } from "@/components/ui/StatCard";
import { Drawer } from "@/components/ui/Drawer";
import { SectionCard } from "@/components/ui/SectionCard";
import { FormField } from "@/components/ui/FormField";
import { EmptyState } from "@/components/EmptyState";
import { UserCardsSkeleton } from "@/components/LoadingSkeleton";
import {
  Users, Plus, Loader2, Shield, Eye, Trash2, CheckSquare,
  KeyRound, Search, Pencil, X, UserCheck,
} from "lucide-react";
import toast from "react-hot-toast";
import { FEATURES, FEATURE_LABELS, type Feature } from "@/lib/permissions";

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

function timeAgo(iso: string) {
  const diff = Date.now() - new Date(iso).getTime();
  const m = Math.floor(diff / 60000);
  if (m < 1) return "just now";
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.floor(h / 24);
  if (d < 30) return `${d}d ago`;
  return new Date(iso).toLocaleDateString();
}

function UserAvatar({ user, size = "md" }: { user: AdminUser; size?: "sm" | "md" | "lg" }) {
  const isAdmin = user.role === "admin";
  const initials = (user.full_name || user.username).slice(0, 2).toUpperCase();
  const sizeClass = size === "lg" ? "w-12 h-12 text-base" : size === "sm" ? "w-7 h-7 text-[10px]" : "w-9 h-9 text-xs";
  return (
    <div className={`${sizeClass} rounded-full flex items-center justify-center font-semibold flex-shrink-0 ${
      isAdmin ? "bg-warning/15 text-warning" : "bg-primary-600/15 text-primary-400"
    }`}>
      {initials}
    </div>
  );
}

export default function AdminUsersPage() {
  const router = useRouter();
  const user = useRequireAuth();
  const queryClient = useQueryClient();

  const [showCreate, setShowCreate] = useState(false);
  const [selectedUser, setSelectedUser] = useState<AdminUser | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<AdminUser | null>(null);
  const [search, setSearch] = useState("");

  // Permission drafts keyed by user id
  const [pendingPerms, setPendingPerms] = useState<Record<number, string[]>>({});
  // Password reset drafts keyed by user id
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
    if (user && user.role !== "admin") router.replace("/dashboard");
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
    mutationFn: (payload: { id: number; role?: Role; permissions?: string[]; password?: string }) =>
      usersApi.update(payload.id, { role: payload.role, permissions: payload.permissions, password: payload.password }),
    onSuccess: (_data, vars) => {
      if (vars.password) {
        toast.success("Password reset");
        setShowPasswordFor(null);
        setPasswordDrafts((p) => { const n = { ...p }; delete n[vars.id]; return n; });
      } else if (vars.permissions !== undefined) {
        toast.success("Permissions saved");
        setPendingPerms((p) => { const n = { ...p }; delete n[vars.id]; return n; });
      } else {
        toast.success("Role updated");
      }
      // Sync selected user if open
      queryClient.invalidateQueries({ queryKey: ["adminUsers"] });
    },
    onError: (err: { response?: { data?: { detail?: string } } }) =>
      toast.error(err.response?.data?.detail || "Update failed"),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => usersApi.remove(id),
    onSuccess: () => {
      toast.success("User removed");
      setDeleteTarget(null);
      setSelectedUser(null);
      queryClient.invalidateQueries({ queryKey: ["adminUsers"] });
    },
    onError: (err: { response?: { data?: { detail?: string } } }) =>
      toast.error(err.response?.data?.detail || "Failed to remove user"),
  });

  const getPerms = (u: AdminUser) => pendingPerms[u.id] ?? u.permissions ?? [];

  const togglePerm = (u: AdminUser, feature: Feature) => {
    const current = getPerms(u);
    const next = current.includes(feature)
      ? current.filter((f) => f !== feature)
      : [...current, feature];
    setPendingPerms((p) => ({ ...p, [u.id]: next }));
  };

  const savePerms = (u: AdminUser) => {
    updateMutation.mutate({ id: u.id, permissions: getPerms(u) });
  };

  const toggleFormPerm = (feature: Feature) => {
    setForm((f) => ({
      ...f,
      permissions: f.permissions.includes(feature)
        ? f.permissions.filter((p) => p !== feature)
        : [...f.permissions, feature],
    }));
  };

  const filtered = (users ?? []).filter((u) => {
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      u.email.toLowerCase().includes(q) ||
      u.username.toLowerCase().includes(q) ||
      (u.full_name ?? "").toLowerCase().includes(q)
    );
  });

  // Derive stats from full list (not filtered)
  const totalUsers = users?.length ?? 0;
  const adminCount = users?.filter((u) => u.role === "admin").length ?? 0;
  const viewerCount = users?.filter((u) => u.role === "viewer").length ?? 0;
  const customPermsCount = users?.filter((u) => u.role === "viewer" && u.permissions.length > 0).length ?? 0;

  // Sync selectedUser from latest query data so edits reflect immediately
  const liveSelected = selectedUser
    ? (users?.find((u) => u.id === selectedUser.id) ?? selectedUser)
    : null;

  if (!user || user.role !== "admin") {
    return (
      <PageLayout>
        <p className="text-dark-400 text-sm">Checking access…</p>
      </PageLayout>
    );
  }

  return (
    <PageLayout>
      {/* Page header */}
      <div className="page-header">
        <div>
          <h1 className="page-title flex items-center gap-2">
            <Users className="w-7 h-7 text-primary-400" /> Users & Permissions
          </h1>
          <p className="page-subtitle">Manage accounts, roles, and per-feature access</p>
        </div>
      </div>

      {/* Stats bar */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-6">
        <StatCard label="Total Users" value={totalUsers} icon={Users} tone="neutral" loading={isLoading} />
        <StatCard label="Admins" value={adminCount} icon={Shield} tone="warning" loading={isLoading} />
        <StatCard label="Viewers" value={viewerCount} icon={Eye} tone="info" loading={isLoading} />
        <StatCard label="Custom Perms" value={customPermsCount} icon={CheckSquare} tone="primary" loading={isLoading} />
      </div>

      {/* Search + create row */}
      <div className="flex items-center gap-3 mb-4">
        <div className="relative flex-1 max-w-sm">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-dark-500 pointer-events-none" />
          <input
            className="input !pl-9 w-full"
            placeholder="Search by name, email, or username…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch("")}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-dark-500 hover:text-dark-300"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
        <button
          type="button"
          onClick={() => setShowCreate(true)}
          className="btn-primary flex items-center gap-2 text-sm flex-shrink-0"
        >
          <Plus className="w-4 h-4" /> New user
        </button>
      </div>

      {/* User list */}
      {isLoading ? (
        <UserCardsSkeleton rows={3} />
      ) : !users?.length ? (
        <div className="card">
          <EmptyState icon={Users} title="No users yet" description="Create the first account with the New user button." />
        </div>
      ) : !filtered.length ? (
        <div className="card">
          <EmptyState icon={Search} title="No results" description={`No users match "${search}".`} />
        </div>
      ) : (
        <div className="card !p-0 overflow-hidden divide-y divide-dark-700/40">
          {filtered.map((u) => {
            const isAdminUser = u.role === "admin";
            const isSelf = u.id === user.id;
            return (
              <div
                key={u.id}
                className="flex items-center gap-4 px-5 py-3.5 hover:bg-dark-800/50 transition-colors cursor-pointer"
                onClick={() => setSelectedUser(u)}
              >
                <UserAvatar user={u} />

                {/* Identity */}
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-sm font-semibold text-dark-100 truncate">{u.email}</span>
                    {isSelf && <span className="badge badge-blue text-[10px]">you</span>}
                  </div>
                  <p className="text-xs text-dark-500 truncate">
                    @{u.username}
                    {u.full_name ? ` · ${u.full_name}` : ""}
                    {" · "}joined {timeAgo(u.created_at)}
                  </p>
                </div>

                {/* Permissions summary */}
                <div className="hidden sm:flex items-center gap-1.5 flex-shrink-0">
                  {isAdminUser ? (
                    <span className="text-xs text-warning/70">All features</span>
                  ) : u.permissions.length === 0 ? (
                    <span className="text-xs text-dark-600">No features</span>
                  ) : (
                    <span className="text-xs text-dark-400">{u.permissions.length} feature{u.permissions.length !== 1 ? "s" : ""}</span>
                  )}
                </div>

                {/* Role badge */}
                <div className="flex-shrink-0">
                  {isAdminUser ? (
                    <span className="badge badge-orange flex items-center gap-1">
                      <Shield className="w-3 h-3" /> Admin
                    </span>
                  ) : (
                    <span className="badge badge-gray flex items-center gap-1">
                      <Eye className="w-3 h-3" /> Viewer
                    </span>
                  )}
                </div>

                {/* Actions */}
                <div className="flex items-center gap-2 flex-shrink-0" onClick={(e) => e.stopPropagation()}>
                  <button
                    type="button"
                    className="btn-secondary !px-2.5 !py-1.5 text-sm"
                    onClick={() => setSelectedUser(u)}
                    title="Edit user"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    className="btn-secondary !px-2.5 !py-1.5 text-sm border-danger/25 text-danger hover:bg-danger/10 hover:border-danger/40 disabled:opacity-40"
                    onClick={() => setDeleteTarget(u)}
                    disabled={isSelf}
                    title={isSelf ? "You cannot delete your own account" : "Remove user"}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* ── Edit Drawer ── */}
      {liveSelected && (() => {
        const u = liveSelected;
        const isSelf = u.id === user.id;
        const isAdminUser = u.role === "admin";
        const workingPerms = getPerms(u);
        const isDirty = !!pendingPerms[u.id];
        const isSavingPerms = updateMutation.isPending && (updateMutation.variables as { id: number; permissions?: string[] })?.permissions !== undefined && (updateMutation.variables as { id: number })?.id === u.id;
        const isSavingRole = updateMutation.isPending && (updateMutation.variables as { id: number; role?: string })?.role !== undefined && (updateMutation.variables as { id: number })?.id === u.id;
        const isSavingPw = updateMutation.isPending && (updateMutation.variables as { id: number; password?: string })?.password !== undefined && (updateMutation.variables as { id: number })?.id === u.id;

        return (
          <Drawer
            open
            onClose={() => {
              setSelectedUser(null);
              setShowPasswordFor(null);
            }}
            title="Edit User"
            subtitle={u.email}
            width="md"
          >
            <div className="space-y-5">

              {/* Identity card */}
              <div className="flex items-center gap-4 p-4 rounded-xl bg-dark-800/60 border border-dark-700/40">
                <UserAvatar user={u} size="lg" />
                <div>
                  <p className="text-sm font-semibold text-dark-100">{u.full_name || u.username}</p>
                  <p className="text-xs text-dark-400">{u.email}</p>
                  <p className="text-xs text-dark-600 mt-0.5">@{u.username} · joined {timeAgo(u.created_at)}</p>
                </div>
              </div>

              {/* Role */}
              <SectionCard title="Role" icon={Shield}>
                {isSelf ? (
                  <p className="text-xs text-dark-500">You cannot change your own role.</p>
                ) : (
                  <div className="grid grid-cols-2 gap-2">
                    {(["admin", "viewer"] as Role[]).map((r) => {
                      const active = u.role === r;
                      return (
                        <button
                          key={r}
                          type="button"
                          disabled={isSavingRole}
                          onClick={() => !active && updateMutation.mutate({ id: u.id, role: r })}
                          className={`flex flex-col items-start gap-1 p-3 rounded-lg border text-left transition-all ${
                            active
                              ? r === "admin"
                                ? "bg-warning/10 border-warning/30 text-warning"
                                : "bg-primary-600/10 border-primary-500/30 text-primary-300"
                              : "bg-dark-900/40 border-dark-700/30 hover:border-dark-600 text-dark-400"
                          }`}
                        >
                          <span className="flex items-center gap-1.5 text-sm font-medium capitalize">
                            {r === "admin" ? <Shield className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                            {r}
                            {isSavingRole && active && <Loader2 className="w-3 h-3 animate-spin ml-1" />}
                          </span>
                          <span className="text-[11px] leading-tight opacity-70">
                            {r === "admin" ? "Full access to everything" : "Access controlled by features"}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </SectionCard>

              {/* Feature permissions — only meaningful for viewers */}
              {!isAdminUser && (
                <SectionCard title="Feature Access" icon={CheckSquare}>
                  {isSelf ? (
                    <p className="text-xs text-dark-500">You cannot edit your own permissions.</p>
                  ) : (
                    <>
                      <div className="grid grid-cols-2 gap-2">
                        {FEATURES.map((feature) => {
                          const checked = workingPerms.includes(feature);
                          return (
                            <label
                              key={feature}
                              className={`flex items-center gap-2.5 p-2.5 rounded-lg border cursor-pointer select-none transition-all ${
                                checked
                                  ? "bg-primary-600/10 border-primary-500/30 hover:border-primary-500/50"
                                  : "bg-dark-900/40 border-dark-700/30 hover:border-dark-600/50"
                              }`}
                            >
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() => togglePerm(u, feature)}
                                className="accent-primary-500 w-4 h-4"
                              />
                              <span className={`text-xs font-medium ${checked ? "text-primary-300" : "text-dark-400"}`}>
                                {FEATURE_LABELS[feature]}
                              </span>
                            </label>
                          );
                        })}
                      </div>
                      {isDirty && (
                        <div className="mt-3 flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => savePerms(u)}
                            disabled={isSavingPerms}
                            className="btn-primary text-xs !py-1.5 !px-3 flex items-center gap-1.5"
                          >
                            {isSavingPerms && <Loader2 className="w-3 h-3 animate-spin" />}
                            {isSavingPerms ? "Saving…" : "Save permissions"}
                          </button>
                          <button
                            type="button"
                            onClick={() => setPendingPerms((p) => { const n = { ...p }; delete n[u.id]; return n; })}
                            disabled={isSavingPerms}
                            className="btn-secondary text-xs !py-1.5 !px-3"
                          >
                            Discard
                          </button>
                        </div>
                      )}
                    </>
                  )}
                </SectionCard>
              )}

              {isAdminUser && (
                <div className="flex items-center gap-2 px-1 text-xs text-warning/70">
                  <Shield className="w-3.5 h-3.5" />
                  Admin role grants full access to all features — no per-feature config needed.
                </div>
              )}

              {/* Password reset */}
              <SectionCard title="Reset Password" icon={KeyRound}>
                {showPasswordFor === u.id ? (
                  <div className="space-y-2">
                    <input
                      type="password"
                      placeholder="New password (min 8 chars)"
                      className="input w-full"
                      value={passwordDrafts[u.id] ?? ""}
                      onChange={(e) => setPasswordDrafts((p) => ({ ...p, [u.id]: e.target.value }))}
                      autoFocus
                      onKeyDown={(e) => {
                        if (e.key === "Enter" && (passwordDrafts[u.id]?.length ?? 0) >= 8) {
                          updateMutation.mutate({ id: u.id, password: passwordDrafts[u.id] });
                        }
                        if (e.key === "Escape") setShowPasswordFor(null);
                      }}
                    />
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => updateMutation.mutate({ id: u.id, password: passwordDrafts[u.id] ?? "" })}
                        disabled={(passwordDrafts[u.id]?.length ?? 0) < 8 || isSavingPw}
                        className="btn-primary text-xs !py-1.5 !px-3 flex items-center gap-1.5"
                      >
                        {isSavingPw && <Loader2 className="w-3 h-3 animate-spin" />}
                        {isSavingPw ? "Setting…" : "Set password"}
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowPasswordFor(null)}
                        className="btn-secondary text-xs !py-1.5 !px-3"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setShowPasswordFor(u.id)}
                    className="flex items-center gap-1.5 text-sm text-dark-400 hover:text-primary-400 transition-colors"
                  >
                    <KeyRound className="w-4 h-4" /> Set a new password for this user
                  </button>
                )}
              </SectionCard>

              {/* Danger zone */}
              <section className="card !border-danger/20">
                <h2 className="section-title text-danger mb-3">
                  <Trash2 className="w-4 h-4" /> Danger Zone
                </h2>
                {isSelf ? (
                  <p className="text-xs text-dark-500">You cannot delete your own account.</p>
                ) : (
                  <div className="flex items-center justify-between gap-4">
                    <div>
                      <p className="text-sm text-dark-200">Remove this user</p>
                      <p className="text-xs text-dark-500 mt-0.5">Deletes their chat history, AWS credentials, and cost reports.</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(u)}
                      className="btn-danger flex items-center gap-1.5 text-sm flex-shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" /> Remove
                    </button>
                  </div>
                )}
              </section>

            </div>
          </Drawer>
        );
      })()}

      {/* ── Create user Drawer ── */}
      <Drawer
        open={showCreate}
        onClose={() => {
          setShowCreate(false);
          setForm({ email: "", username: "", password: "", full_name: "", role: "viewer", permissions: [] });
        }}
        title="New User"
        subtitle="Fill in the details below to create an account"
        width="md"
        footer={
          <button
            type="button"
            onClick={() => createMutation.mutate()}
            disabled={!form.email.trim() || !form.username.trim() || form.password.length < 8 || createMutation.isPending}
            className="btn-primary w-full flex items-center justify-center gap-2"
          >
            {createMutation.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <UserCheck className="w-4 h-4" />}
            {createMutation.isPending ? "Creating…" : "Create user"}
          </button>
        }
      >
        <div className="space-y-5">

          {/* Live avatar preview */}
          <div className="flex items-center gap-4 p-4 rounded-xl bg-dark-800/60 border border-dark-700/40">
            <div className={`w-12 h-12 rounded-full flex items-center justify-center font-semibold text-base flex-shrink-0 ${
              form.role === "admin" ? "bg-warning/15 text-warning" : "bg-primary-600/15 text-primary-400"
            }`}>
              {(form.full_name || form.username || "?").slice(0, 2).toUpperCase()}
            </div>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-dark-100 truncate">
                {form.full_name || form.username || <span className="text-dark-600 italic">No name yet</span>}
              </p>
              <p className="text-xs text-dark-500 truncate">
                {form.email || <span className="text-dark-700 italic">No email yet</span>}
              </p>
              <p className="text-xs text-dark-600 mt-0.5">
                {form.username ? `@${form.username}` : <span className="italic">No username yet</span>}
              </p>
            </div>
          </div>

          {/* Identity */}
          <SectionCard title="Identity" icon={UserCheck}>
            <div className="space-y-3">
              <FormField label="Email" required>
                <input
                  type="email"
                  className="input w-full"
                  autoFocus
                  placeholder="user@company.com"
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                />
              </FormField>
              <div className="grid grid-cols-2 gap-3">
                <FormField label="Username" required>
                  <input
                    className="input w-full"
                    placeholder="jsmith"
                    value={form.username}
                    onChange={(e) => setForm({ ...form, username: e.target.value })}
                  />
                </FormField>
                <FormField label="Full name">
                  <input
                    className="input w-full"
                    placeholder="Jane Smith"
                    value={form.full_name}
                    onChange={(e) => setForm({ ...form, full_name: e.target.value })}
                  />
                </FormField>
              </div>
            </div>
          </SectionCard>

          {/* Password */}
          <SectionCard title="Security" icon={KeyRound}>
            <FormField label="Password" required hint="Minimum 8 characters">
              <input
                type="password"
                className="input w-full"
                placeholder="••••••••"
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
                minLength={8}
              />
            </FormField>
            {/* Password strength bar */}
            {form.password.length > 0 && (() => {
              const len = form.password.length;
              const hasUpper = /[A-Z]/.test(form.password);
              const hasNum = /[0-9]/.test(form.password);
              const hasSymbol = /[^a-zA-Z0-9]/.test(form.password);
              const score = (len >= 8 ? 1 : 0) + (len >= 12 ? 1 : 0) + ((hasUpper ? 1 : 0) + (hasNum ? 1 : 0) + (hasSymbol ? 1 : 0) >= 2 ? 1 : 0);
              const labels = ["Weak", "Fair", "Strong"];
              const colors = ["bg-danger", "bg-warning", "bg-success"];
              const textColors = ["text-danger", "text-warning", "text-success"];
              return (
                <div className="mt-2 space-y-1">
                  <div className="flex gap-1">
                    {[0, 1, 2].map((i) => (
                      <div key={i} className={`h-1 flex-1 rounded-full transition-all ${i <= score - 1 ? colors[score - 1] : "bg-dark-700"}`} />
                    ))}
                  </div>
                  <p className={`text-[11px] font-medium ${textColors[score - 1] ?? "text-dark-500"}`}>
                    {score > 0 ? labels[score - 1] : "Too short"}
                  </p>
                </div>
              );
            })()}
          </SectionCard>

          {/* Role */}
          <SectionCard title="Role" icon={Shield}>
            <div className="grid grid-cols-2 gap-2">
              {(["admin", "viewer"] as Role[]).map((r) => {
                const active = form.role === r;
                return (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setForm({ ...form, role: r, permissions: r === "admin" ? [] : form.permissions })}
                    className={`flex flex-col items-start gap-1 p-3 rounded-lg border text-left transition-all ${
                      active
                        ? r === "admin"
                          ? "bg-warning/10 border-warning/30 text-warning"
                          : "bg-primary-600/10 border-primary-500/30 text-primary-300"
                        : "bg-dark-900/40 border-dark-700/30 hover:border-dark-600 text-dark-400"
                    }`}
                  >
                    <span className="flex items-center gap-1.5 text-sm font-medium capitalize">
                      {r === "admin" ? <Shield className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                      {r}
                    </span>
                    <span className="text-[11px] leading-tight opacity-70">
                      {r === "admin" ? "Full access to everything" : "Access controlled by features"}
                    </span>
                  </button>
                );
              })}
            </div>
          </SectionCard>

          {/* Feature permissions — only for viewer */}
          {form.role === "viewer" && (
            <SectionCard title="Feature Access" icon={CheckSquare} description="Choose which sections this user can access.">
              <div className="grid grid-cols-2 gap-2">
                {FEATURES.map((feature) => {
                  const checked = form.permissions.includes(feature);
                  return (
                    <label
                      key={feature}
                      className={`flex items-center gap-2.5 p-2.5 rounded-lg border cursor-pointer select-none transition-all ${
                        checked
                          ? "bg-primary-600/10 border-primary-500/30 hover:border-primary-500/50"
                          : "bg-dark-900/40 border-dark-700/30 hover:border-dark-600/50"
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleFormPerm(feature)}
                        className="accent-primary-500 w-4 h-4"
                      />
                      <span className={`text-xs font-medium ${checked ? "text-primary-300" : "text-dark-400"}`}>
                        {FEATURE_LABELS[feature]}
                      </span>
                    </label>
                  );
                })}
              </div>
              {form.permissions.length === 0 && (
                <p className="text-xs text-dark-600 mt-2 italic">No features selected — user won&apos;t see any pages.</p>
              )}
            </SectionCard>
          )}

        </div>
      </Drawer>

      {/* Delete confirmation */}
      <ConfirmDialog
        open={!!deleteTarget}
        destructive
        title="Remove user?"
        message={
          deleteTarget ? (
            <span>
              Remove <span className="font-medium text-dark-100">{deleteTarget.email}</span>? Their chat history, AWS credentials, and cost reports will be permanently deleted.
            </span>
          ) : null
        }
        confirmLabel="Remove"
        loading={deleteMutation.isPending}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => { if (deleteTarget) deleteMutation.mutate(deleteTarget.id); }}
      />
    </PageLayout>
  );
}
