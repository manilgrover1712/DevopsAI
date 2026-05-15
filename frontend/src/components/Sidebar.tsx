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
  Box,
  ChevronRight,
  Settings,
  Sun,
  Moon,
} from "lucide-react";
import { useAuthStore } from "@/stores/auth";
import { useThemeStore } from "@/stores/theme";
import { cn } from "@/lib/utils";

const navItems = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/chat", label: "AI Chat", icon: MessageSquare },
  { href: "/logs", label: "Log Analyzer", icon: FileText },
  { href: "/incidents", label: "Incidents", icon: AlertTriangle },
  { href: "/kubernetes", label: "Kubernetes", icon: Box },
  { href: "/aws", label: "AWS Config", icon: Cloud },
];

export default function Sidebar() {
  const pathname = usePathname();
  const router = useRouter();
  const { user, logout } = useAuthStore();
  const { theme, toggleTheme } = useThemeStore();

  const handleLogout = () => {
    logout();
    router.push("/login");
  };

  return (
    <aside className="w-64 bg-dark-900/80 backdrop-blur-xl border-r border-dark-700/50 flex flex-col h-screen fixed left-0 top-0 z-30">
      {/* Logo */}
      <div className="p-5 border-b border-dark-700/50">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-primary-500 to-primary-700 flex items-center justify-center shadow-lg shadow-primary-600/20">
            <Bot className="w-5 h-5 text-white" />
          </div>
          <div>
            <h1 className="text-base font-bold text-dark-100 tracking-tight">OpsPilot AI</h1>
            <p className="text-[11px] text-dark-400 font-medium">DevOps Intelligence</p>
          </div>
        </div>
      </div>

      {/* Navigation */}
      <nav className="flex-1 p-3 space-y-0.5 overflow-y-auto">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = pathname === item.href;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "group flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all duration-200",
                isActive
                  ? "bg-primary-600/15 text-primary-400 shadow-sm"
                  : "text-dark-400 hover:bg-dark-800/60 hover:text-dark-200"
              )}
            >
              <Icon className={cn("w-[18px] h-[18px] transition-colors", isActive && "text-primary-400")} />
              <span className="flex-1">{item.label}</span>
              {isActive && <ChevronRight className="w-3.5 h-3.5 text-primary-500/60" />}
            </Link>
          );
        })}
      </nav>

      {/* User */}
      <div className="p-3 border-t border-dark-700/50">
        <div className="flex items-center gap-3 p-2 rounded-xl hover:bg-dark-800/40 transition-colors">
          <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-dark-600 to-dark-700 flex items-center justify-center text-xs font-bold text-dark-200 uppercase">
            {user?.username?.charAt(0) || "?"}
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-sm font-medium text-dark-200 truncate">{user?.username}</p>
            <p className="text-[11px] text-dark-500 truncate capitalize">{user?.role?.replace("_", " ")}</p>
          </div>
          <button
            onClick={toggleTheme}
            className="p-1.5 text-dark-500 hover:text-dark-200 rounded-lg hover:bg-dark-700/30 transition-all"
            title={theme === "light" ? "Switch to dark theme" : "Switch to light theme"}
            aria-label="Toggle theme"
          >
            {theme === "light" ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
          <button
            onClick={() => router.push("/settings")}
            className="p-1.5 text-dark-500 hover:text-dark-200 rounded-lg hover:bg-dark-700/30 transition-all"
            title="Settings"
            aria-label="Settings"
          >
            <Settings className="w-4 h-4" />
          </button>
          <button
            onClick={handleLogout}
            className="p-1.5 text-dark-500 hover:text-red-400 rounded-lg hover:bg-red-500/10 transition-all"
            title="Sign out"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>
    </aside>
  );
}
