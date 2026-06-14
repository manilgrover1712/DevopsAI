"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  LayoutDashboard,
  MessageSquare,
  FileText,
  AlertTriangle,
  LogOut,
  Bot,
  Cloud,
  DollarSign,
  Box,
  ChevronRight,
  Settings,
  Sun,
  Moon,
  Users,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  ShieldCheck,
  ShieldAlert,
} from "lucide-react";
import { useAuthStore } from "@/stores/auth";
import { useThemeStore } from "@/stores/theme";
import { useSidebarStore, usePaletteStore } from "@/stores/ui";
import { cn } from "@/lib/utils";
import { hasFeature, type Feature } from "@/lib/permissions";

const allNavItems: { href: string; label: string; icon: typeof LayoutDashboard; feature: Feature | null }[] = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard, feature: null },
  { href: "/chat", label: "AI Chat", icon: MessageSquare, feature: "chat" },
  { href: "/logs", label: "Log Analyzer", icon: FileText, feature: "logs" },
  { href: "/incidents", label: "Incidents", icon: AlertTriangle, feature: "incidents" },
  { href: "/kubernetes", label: "Kubernetes", icon: Box, feature: "kubernetes" },
  { href: "/aws", label: "AWS Config", icon: Cloud, feature: "aws" },
  { href: "/aws/cost", label: "AWS Cost", icon: DollarSign, feature: "cost" },
  { href: "/aws/iam", label: "IAM Analyzer", icon: ShieldAlert, feature: "iam" as Feature },
  { href: "/monitoring", label: "Health Monitors", icon: ShieldCheck, feature: "monitoring" as Feature },
];

export default function Sidebar() {
  const pathname = usePathname();
  const router = useRouter();
  const { user, logout } = useAuthStore();
  const { theme, toggleTheme } = useThemeStore();
  const { collapsed, toggle } = useSidebarStore();
  const openPalette = usePaletteStore((s) => s.openPalette);

  const navItems = [
    ...allNavItems.filter(
      (item) => item.feature === null || hasFeature(user, item.feature)
    ),
    ...(user?.role === "admin" ? [{ href: "/admin/users", label: "Users", icon: Users, feature: null as null }] : []),
  ];

  const handleLogout = () => {
    logout();
    router.push("/login");
  };

  return (
    <aside
      style={{ width: collapsed ? "4rem" : "16rem", transition: "width 0.2s ease-in-out" }}
      className="bg-dark-900/90 backdrop-blur-xl border-r border-dark-700/50 flex flex-col h-screen fixed left-0 top-0 z-30"
    >
      {/* Logo + collapse toggle */}
      <div className={cn("p-3 border-b border-dark-700/50 flex items-center", collapsed ? "justify-center" : "justify-between")}>
        <div className={cn("flex items-center gap-3 min-w-0", collapsed && "justify-center")}>
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-primary-500 to-primary-700 flex items-center justify-center shadow-lg shadow-primary-600/20 flex-shrink-0">
            <Bot className="w-4.5 h-4.5 text-white" />
          </div>
          {!collapsed && (
            <div className="min-w-0">
              <h1 className="text-sm font-bold text-dark-100 tracking-tight truncate">OpsPilot AI</h1>
              <p className="text-[10px] text-dark-400 font-medium">DevOps Intelligence</p>
            </div>
          )}
        </div>
        {!collapsed && (
          <button
            onClick={toggle}
            className="p-1.5 text-dark-500 hover:text-dark-200 rounded-lg hover:bg-dark-700/30 transition-all flex-shrink-0"
            title="Collapse sidebar"
            aria-label="Collapse sidebar"
          >
            <PanelLeftClose className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* ⌘K search hint (only expanded) */}
      {!collapsed && (
        <button
          onClick={openPalette}
          className="mx-3 mt-3 flex items-center gap-2 px-3 py-2 rounded-xl text-xs text-dark-500 bg-dark-800/40 border border-dark-700/40 hover:border-dark-600/60 hover:text-dark-300 transition-all group"
        >
          <Search className="w-3.5 h-3.5 flex-shrink-0" />
          <span className="flex-1 text-left">Search…</span>
          <kbd className="text-[10px] bg-dark-700/50 border border-dark-600/40 px-1.5 py-0.5 rounded font-mono">⌘K</kbd>
        </button>
      )}
      {collapsed && (
        <button
          onClick={openPalette}
          className="mx-auto mt-3 p-2 text-dark-500 hover:text-dark-200 rounded-lg hover:bg-dark-700/30 transition-all"
          title="Search (⌘K)"
        >
          <Search className="w-4 h-4" />
        </button>
      )}

      {/* Navigation */}
      <nav className="flex-1 p-2 space-y-0.5 overflow-y-auto mt-1">
        {/* Expand toggle when collapsed */}
        {collapsed && (
          <button
            onClick={toggle}
            className="w-full flex items-center justify-center p-2.5 rounded-xl text-dark-600 hover:text-dark-300 hover:bg-dark-800/60 transition-all mb-1"
            title="Expand sidebar"
          >
            <PanelLeftOpen className="w-4 h-4" />
          </button>
        )}
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive =
            item.href === "/admin/users" ? pathname.startsWith("/admin") : pathname === item.href;
          return (
            <Link
              key={item.href}
              href={item.href}
              title={collapsed ? item.label : undefined}
              className={cn(
                "group flex items-center gap-3 rounded-xl text-sm font-medium transition-all duration-150",
                collapsed ? "px-0 py-2.5 justify-center" : "px-3 py-2.5",
                isActive
                  ? "bg-primary-600/15 text-primary-400"
                  : "text-dark-400 hover:bg-dark-800/60 hover:text-dark-200"
              )}
            >
              <Icon className={cn("w-[18px] h-[18px] flex-shrink-0 transition-colors", isActive && "text-primary-400")} />
              {!collapsed && <span className="flex-1 truncate">{item.label}</span>}
              {!collapsed && isActive && <ChevronRight className="w-3.5 h-3.5 text-primary-500/60 flex-shrink-0" />}
            </Link>
          );
        })}
      </nav>

      {/* User footer */}
      <div className="p-2 border-t border-dark-700/50">
        {collapsed ? (
          /* Collapsed: icon stack */
          <div className="flex flex-col items-center gap-1.5 py-1">
            <div
              className="w-8 h-8 rounded-lg bg-gradient-to-br from-dark-600 to-dark-700 flex items-center justify-center text-xs font-bold text-dark-200 uppercase"
              title={user?.username}
            >
              {user?.username?.charAt(0) || "?"}
            </div>
            <button onClick={toggleTheme} className="p-1.5 text-dark-500 hover:text-dark-200 rounded-lg hover:bg-dark-700/30 transition-all" title={theme === "light" ? "Dark mode" : "Light mode"}>
              {theme === "light" ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
            <button onClick={() => router.push("/settings")} className="p-1.5 text-dark-500 hover:text-dark-200 rounded-lg hover:bg-dark-700/30 transition-all" title="Settings">
              <Settings className="w-4 h-4" />
            </button>
            <button onClick={handleLogout} className="p-1.5 text-dark-500 hover:text-danger rounded-lg hover:bg-danger/10 transition-all" title="Sign out">
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        ) : (
          /* Expanded: full user row */
          <div className="flex items-center gap-2 p-2 rounded-xl hover:bg-dark-800/40 transition-colors">
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-dark-600 to-dark-700 flex items-center justify-center text-xs font-bold text-dark-200 uppercase flex-shrink-0">
              {user?.username?.charAt(0) || "?"}
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium text-dark-200 truncate">{user?.username}</p>
              <p className="text-[11px] text-dark-500 truncate capitalize">{user?.role?.replace("_", " ")}</p>
            </div>
            <button onClick={toggleTheme} className="p-1.5 text-dark-500 hover:text-dark-200 rounded-lg hover:bg-dark-700/30 transition-all" title={theme === "light" ? "Dark mode" : "Light mode"} aria-label="Toggle theme">
              {theme === "light" ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
            <button onClick={() => router.push("/settings")} className="p-1.5 text-dark-500 hover:text-dark-200 rounded-lg hover:bg-dark-700/30 transition-all" title="Settings" aria-label="Settings">
              <Settings className="w-4 h-4" />
            </button>
            <button onClick={handleLogout} className="p-1.5 text-dark-500 hover:text-danger rounded-lg hover:bg-danger/10 transition-all" title="Sign out">
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>
    </aside>
  );
}
