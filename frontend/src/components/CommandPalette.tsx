"use client";

import { useEffect, useRef, useState, useMemo } from "react";
import { useRouter } from "next/navigation";
import {
  Search,
  LayoutDashboard,
  MessageSquare,
  FileText,
  AlertTriangle,
  Box,
  Cloud,
  DollarSign,
  Users,
  Settings,
  Sun,
  Moon,
  LogOut,
  ArrowRight,
  Sparkles,
  Loader2,
  ShieldCheck,
  ShieldAlert,
  Wifi,
  WifiOff,
  Lock,
} from "lucide-react";
import { usePaletteStore } from "@/stores/ui";
import { useAuthStore } from "@/stores/auth";
import { useThemeStore } from "@/stores/theme";
import { hasFeature } from "@/lib/permissions";
import { searchApi, monitorsApi, projectsApi, type EndpointMonitor, type MonitorProject } from "@/lib/api";
import { cn } from "@/lib/utils";

interface Command {
  id: string;
  label: string;
  group: string;
  icon: typeof Search;
  action: () => void;
  keywords?: string;
}

export function CommandPalette() {
  const open = usePaletteStore((s) => s.open);
  const router = useRouter();
  const user = useAuthStore((s) => s.user);
  const theme = useThemeStore((s) => s.theme);
  const closePalette = usePaletteStore.getState().closePalette;
  const logout = useAuthStore.getState().logout;
  const toggleTheme = useThemeStore.getState().toggleTheme;

  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  // Load monitors + projects for live search (lazy — only when palette is open)
  const [monitors, setMonitors] = useState<EndpointMonitor[]>([]);
  const [monProjects, setMonProjects] = useState<MonitorProject[]>([]);
  useEffect(() => {
    if (!open) return;
    monitorsApi.list().then((r) => setMonitors(r.data)).catch(() => {});
    projectsApi.list().then((r) => setMonProjects(r.data)).catch(() => {});
  }, [open]);

  // Semantic knowledge search (debounced) — hits the /search endpoint when the
  // query is long enough, surfacing indexed chat/log knowledge below nav commands.
  const [searchResults, setSearchResults] = useState<string[]>([]);
  const [searching, setSearching] = useState(false);
  useEffect(() => {
    const q = query.trim();
    if (!open || q.length < 3) {
      setSearchResults([]);
      setSearching(false);
      return;
    }
    setSearching(true);
    const t = setTimeout(async () => {
      try {
        const { data } = await searchApi.search(q, 4);
        setSearchResults(data.results ?? []);
      } catch {
        setSearchResults([]);
      } finally {
        setSearching(false);
      }
    }, 300);
    return () => clearTimeout(t);
  }, [query, open]);

  // Build command list based on user permissions
  const commands = useMemo<Command[]>(() => {
    const navigate = (href: string) => () => { router.push(href); closePalette(); };
    const cmds: Command[] = [
      { id: "dashboard", label: "Go to Dashboard", group: "Navigate", icon: LayoutDashboard, action: navigate("/dashboard"), keywords: "home overview" },
    ];
    if (hasFeature(user, "chat"))
      cmds.push({ id: "chat", label: "Open AI Chat", group: "Navigate", icon: MessageSquare, action: navigate("/chat"), keywords: "ask ai infrastructure" });
    if (hasFeature(user, "logs"))
      cmds.push({ id: "logs", label: "Open Log Analyzer", group: "Navigate", icon: FileText, action: navigate("/logs"), keywords: "logs upload analyze" });
    if (hasFeature(user, "incidents"))
      cmds.push({ id: "incidents", label: "Open Incidents", group: "Navigate", icon: AlertTriangle, action: navigate("/incidents"), keywords: "rca outage" });
    if (hasFeature(user, "kubernetes"))
      cmds.push({ id: "k8s", label: "Open Kubernetes", group: "Navigate", icon: Box, action: navigate("/kubernetes"), keywords: "pods clusters k8s" });
    if (hasFeature(user, "aws"))
      cmds.push({ id: "aws", label: "Open AWS Config", group: "Navigate", icon: Cloud, action: navigate("/aws"), keywords: "amazon credentials profiles" });
    if (hasFeature(user, "cost"))
      cmds.push({ id: "cost", label: "Open AWS Cost", group: "Navigate", icon: DollarSign, action: navigate("/aws/cost"), keywords: "savings spend explorer" });
    if (hasFeature(user, "iam"))
      cmds.push({ id: "iam", label: "Open IAM Analyzer", group: "Navigate", icon: ShieldAlert, action: navigate("/aws/iam"), keywords: "iam roles policies amazon security" });
    if (hasFeature(user, "monitoring"))
      cmds.push({ id: "monitoring", label: "Open Health Monitors", group: "Navigate", icon: ShieldCheck, action: navigate("/monitoring"), keywords: "ssl cert uptime endpoint health check" });
    if (user?.role === "admin")
      cmds.push({ id: "users", label: "Open Users & Permissions", group: "Navigate", icon: Users, action: navigate("/admin/users"), keywords: "admin manage roles access" });

    cmds.push({ id: "settings", label: "Open Settings", group: "Navigate", icon: Settings, action: navigate("/settings"), keywords: "theme account preferences" });

    // Actions
    cmds.push({
      id: "toggle-theme",
      label: theme === "dark" ? "Switch to Light Theme" : "Switch to Dark Theme",
      group: "Actions",
      icon: theme === "dark" ? Sun : Moon,
      action: () => { toggleTheme(); closePalette(); },
      keywords: "appearance color mode",
    });
    cmds.push({
      id: "logout",
      label: "Sign Out",
      group: "Actions",
      icon: LogOut,
      action: () => { logout(); router.push("/login"); closePalette(); },
      keywords: "log off exit",
    });

    return cmds;
  }, [user, theme, router, closePalette]);

  const filtered = useMemo(() => {
    if (!query.trim()) return commands;
    const q = query.toLowerCase();
    return commands.filter(
      (c) =>
        c.label.toLowerCase().includes(q) ||
        c.keywords?.includes(q) ||
        c.group.toLowerCase().includes(q)
    );
  }, [commands, query]);

  // Knowledge results from semantic search + an "Ask AI" escape hatch
  const searchCommands = useMemo<Command[]>(() => {
    const q = query.trim();
    if (q.length < 3) return [];
    const askAi = () => {
      router.push(`/chat?q=${encodeURIComponent(q)}`);
      closePalette();
    };
    const cmds: Command[] = searchResults.map((snippet, i) => ({
      id: `search-${i}`,
      label: snippet.length > 100 ? `${snippet.slice(0, 100)}…` : snippet,
      group: "Knowledge",
      icon: Sparkles,
      action: askAi,
    }));
    if (hasFeature(user, "chat"))
      cmds.push({ id: "ask-ai", label: `Ask AI: “${q}”`, group: "Knowledge", icon: MessageSquare, action: askAi });
    return cmds;
  }, [searchResults, query, user, router, closePalette]);

  // Live monitor + project search results
  const monitorCommands = useMemo<Command[]>(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    const navigate = (href: string) => () => { router.push(href); closePalette(); };

    const cmds: Command[] = [];

    // Matching projects
    monProjects
      .filter((p) => p.name.toLowerCase().includes(q))
      .slice(0, 3)
      .forEach((p) => {
        const worst = p.monitors.some((m) => m.last_status === "down") ? "down"
          : p.monitors.some((m) => m.last_status === "degraded") ? "degraded" : "up";
        cmds.push({
          id: `project-${p.id}`,
          label: `${p.name} — ${p.monitors.length} monitor${p.monitors.length !== 1 ? "s" : ""}`,
          group: "Health Monitors",
          icon: worst === "down" ? WifiOff : ShieldCheck,
          action: navigate("/monitoring"),
          keywords: "project ssl uptime",
        });
      });

    // Matching individual monitors
    monitors
      .filter((m) => m.name.toLowerCase().includes(q) || m.url.toLowerCase().includes(q))
      .slice(0, 4)
      .forEach((m) => {
        const icon = m.last_status === "down" ? WifiOff
          : m.last_cert_expiry_days !== null && m.last_cert_expiry_days <= 30 ? Lock
          : m.last_status === "up" ? Wifi : ShieldCheck;
        const certHint = m.last_cert_expiry_days !== null ? ` · SSL ${m.last_cert_expiry_days}d` : "";
        cmds.push({
          id: `monitor-${m.id}`,
          label: `${m.name}${certHint} — ${m.last_status}`,
          group: "Health Monitors",
          icon,
          action: navigate("/monitoring"),
          keywords: m.url,
        });
      });

    return cmds;
  }, [query, monitors, monProjects, router, closePalette]);

  const allFiltered = useMemo(() => [...filtered, ...monitorCommands, ...searchCommands], [filtered, monitorCommands, searchCommands]);

  // Group results
  const grouped = useMemo(() => {
    const map = new Map<string, Command[]>();
    for (const cmd of allFiltered) {
      const g = map.get(cmd.group) ?? [];
      g.push(cmd);
      map.set(cmd.group, g);
    }
    return map;
  }, [allFiltered]);

  const flatFiltered = allFiltered; // for keyboard nav

  // Reset on open
  useEffect(() => {
    if (open) {
      setQuery("");
      setSelected(0);
      setTimeout(() => inputRef.current?.focus(), 10);
    }
  }, [open]);

  // Global ⌘K / Ctrl+K listener
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "k") {
        e.preventDefault();
        usePaletteStore.getState().togglePalette();
      }
      if (e.key === "Escape") usePaletteStore.getState().closePalette();
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, []);

  // Keyboard navigation inside palette
  useEffect(() => {
    if (!open) return;
    const handler = (e: KeyboardEvent) => {
      if (e.key === "ArrowDown") {
        e.preventDefault();
        setSelected((s) => Math.min(s + 1, flatFiltered.length - 1));
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setSelected((s) => Math.max(s - 1, 0));
      } else if (e.key === "Enter") {
        e.preventDefault();
        flatFiltered[selected]?.action();
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [open, flatFiltered, selected]);

  // Scroll selected into view
  useEffect(() => {
    const el = listRef.current?.querySelector(`[data-idx="${selected}"]`);
    el?.scrollIntoView({ block: "nearest" });
  }, [selected]);

  if (!open) return null;

  let cursor = 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-[15vh] bg-black/60 backdrop-blur-sm"
      onClick={closePalette}
    >
      <div
        className="w-full max-w-lg mx-4 bg-dark-800 border border-dark-700/60 rounded-2xl shadow-2xl shadow-black/50 overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Input */}
        <div className="flex items-center gap-3 px-4 py-3.5 border-b border-dark-700/50">
          <Search className="w-4 h-4 text-dark-500 flex-shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => { setQuery(e.target.value); setSelected(0); }}
            placeholder="Search commands or your knowledge base…"
            className="flex-1 bg-transparent text-dark-100 placeholder-dark-500 outline-none text-sm"
          />
          <kbd className="text-[10px] bg-dark-700/60 border border-dark-600/40 px-1.5 py-0.5 rounded font-mono text-dark-400">Esc</kbd>
        </div>

        {/* Results */}
        <div ref={listRef} className="max-h-80 overflow-y-auto py-2">
          {searching && (
            <p className="flex items-center gap-2 text-dark-500 text-xs px-4 py-1.5">
              <Loader2 className="w-3 h-3 animate-spin" /> Searching knowledge…
            </p>
          )}
          {allFiltered.length === 0 ? (
            <p className="text-center text-dark-500 text-sm py-8">
              {searching ? "Searching…" : "No commands or results found"}
            </p>
          ) : (
            Array.from(grouped.entries()).map(([group, items]) => (
              <div key={group}>
                <p className="text-[10px] uppercase tracking-wider text-dark-600 font-semibold px-4 py-1.5">{group}</p>
                {items.map((cmd) => {
                  const idx = cursor++;
                  const isSelected = selected === idx;
                  const Icon = cmd.icon;
                  return (
                    <button
                      key={cmd.id}
                      data-idx={idx}
                      onClick={cmd.action}
                      onMouseEnter={() => setSelected(idx)}
                      className={cn(
                        "w-full flex items-center gap-3 px-4 py-2.5 text-sm text-left transition-colors",
                        isSelected ? "bg-primary-600/15 text-primary-300" : "text-dark-300 hover:bg-dark-700/40"
                      )}
                    >
                      <Icon className={cn("w-4 h-4 flex-shrink-0", isSelected ? "text-primary-400" : "text-dark-500")} />
                      <span className="flex-1 truncate">{cmd.label}</span>
                      {isSelected && <ArrowRight className="w-3.5 h-3.5 text-primary-500/60 flex-shrink-0" />}
                    </button>
                  );
                })}
              </div>
            ))
          )}
        </div>

        {/* Footer hint */}
        <div className="flex items-center gap-4 px-4 py-2.5 border-t border-dark-700/40 text-[11px] text-dark-600">
          <span><kbd className="font-mono bg-dark-700/50 px-1 rounded">↑↓</kbd> navigate</span>
          <span><kbd className="font-mono bg-dark-700/50 px-1 rounded">↵</kbd> select</span>
          <span><kbd className="font-mono bg-dark-700/50 px-1 rounded">Esc</kbd> close</span>
        </div>
      </div>
    </div>
  );
}
