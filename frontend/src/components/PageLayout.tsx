"use client";

import { usePathname } from "next/navigation";
import Link from "next/link";
import { Search, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";
import Sidebar from "@/components/Sidebar";
import { useSidebarStore, usePaletteStore } from "@/stores/ui";
import { HealthStrip } from "@/components/ui/HealthStrip";

interface PageLayoutProps {
  children: React.ReactNode;
  /** "default" = scrollable page with padding. "chat" = full-height flex column (no padding). */
  variant?: "default" | "chat";
  className?: string;
}

const SEGMENT_LABELS: Record<string, string> = {
  dashboard: "Dashboard",
  chat: "AI Chat",
  logs: "Logs",
  incidents: "Incidents",
  kubernetes: "Kubernetes",
  aws: "AWS",
  cost: "Cost",
  admin: "Admin",
  users: "Users",
  settings: "Settings",
  monitoring: "Health Monitors",
  iam: "IAM Analyzer",
};

function Breadcrumb() {
  const pathname = usePathname() || "/";
  const segments = pathname.split("/").filter(Boolean);
  return (
    <nav className="flex items-center gap-1.5 text-xs min-w-0" aria-label="Breadcrumb">
      <Link href="/dashboard" className="text-dark-500 hover:text-dark-200 transition-colors">
        OpsPilot
      </Link>
      {segments.map((seg, i) => {
        const href = "/" + segments.slice(0, i + 1).join("/");
        const last = i === segments.length - 1;
        return (
          <span key={href} className="flex items-center gap-1.5 min-w-0">
            <ChevronRight className="w-3 h-3 text-dark-600 flex-shrink-0" />
            {last ? (
              <span className="text-dark-200 font-medium truncate">{SEGMENT_LABELS[seg] ?? seg}</span>
            ) : (
              <Link href={href} className="text-dark-500 hover:text-dark-200 transition-colors truncate">
                {SEGMENT_LABELS[seg] ?? seg}
              </Link>
            )}
          </span>
        );
      })}
    </nav>
  );
}

/**
 * Wraps every protected page with the Sidebar and a `<main>` whose left-margin
 * tracks the collapsed/expanded sidebar state automatically. The default variant
 * adds a slim topbar: breadcrumb, system-health pills, and a ⌘K search button.
 */
export function PageLayout({ children, variant = "default", className }: PageLayoutProps) {
  const collapsed = useSidebarStore((s) => s.collapsed);
  const openPalette = usePaletteStore((s) => s.openPalette);

  return (
    <div className="flex">
      <Sidebar />
      <main
        style={{ marginLeft: collapsed ? "4rem" : "16rem", transition: "margin-left 0.2s ease-in-out" }}
        className={cn(
          "flex-1 min-w-0",
          variant === "default" && "min-h-screen flex flex-col",
          variant === "chat" && "flex flex-col h-screen",
          className
        )}
      >
        {variant === "default" && (
          <div className="flex items-center justify-between gap-4 px-8 py-2.5 border-b border-dark-700/40 bg-dark-900/40 backdrop-blur-sm sticky top-0 z-20">
            <Breadcrumb />
            <div className="flex items-center gap-3 flex-shrink-0">
              <HealthStrip compact />
              <button
                onClick={openPalette}
                className="flex items-center gap-2 text-xs text-dark-400 hover:text-dark-200 bg-dark-900/60 border border-dark-700/40 hover:border-dark-600/60 rounded-lg px-2.5 py-1.5 transition-colors"
              >
                <Search className="w-3 h-3" />
                Search
                <kbd className="font-mono text-[10px] bg-dark-800/80 border border-dark-700/40 rounded px-1 py-px text-dark-500">
                  ⌘K
                </kbd>
              </button>
            </div>
          </div>
        )}
        {variant === "default" ? (
          <>
            <div className="p-8 flex-1">{children}</div>
            <footer className="sticky bottom-0 z-10 px-8 py-3 border-t border-dark-700/40 bg-dark-900/80 backdrop-blur-sm flex items-center justify-between text-[11px] text-dark-500">
              <span>© {new Date().getFullYear()} Manil Grover · MIT License</span>
              <span className="text-dark-600">Built by Manil Grover</span>
              <span>OpsPilot — DevOps Intelligence Platform</span>
            </footer>
          </>
        ) : children}
      </main>
    </div>
  );
}
