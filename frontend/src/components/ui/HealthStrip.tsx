"use client";

import { useQuery } from "@tanstack/react-query";
import { Database, MemoryStick, Bot } from "lucide-react";
import { healthApi } from "@/lib/api";
import { cn } from "@/lib/utils";

interface HealthCheck {
  ok: boolean;
  error?: string | null;
}

interface HealthResponse {
  status: string;
  checks: {
    db?: HealthCheck;
    redis?: HealthCheck;
    ollama?: HealthCheck;
  };
}

const SERVICES = [
  { key: "db" as const, label: "Database", icon: Database },
  { key: "redis" as const, label: "Redis", icon: MemoryStick },
  { key: "ollama" as const, label: "Ollama", icon: Bot },
];

/** Compact system-health pills (DB / Redis / Ollama), polled every 30s. */
export function HealthStrip({ compact = false }: { compact?: boolean }) {
  const { data, isLoading } = useQuery<HealthResponse>({
    queryKey: ["system-health"],
    queryFn: () => healthApi.get().then((r) => r.data),
    refetchInterval: 30_000,
    retry: 1,
  });

  if (isLoading) {
    return (
      <div className="flex items-center gap-2">
        {SERVICES.map((s) => (
          <div key={s.key} className={cn("h-6 rounded-full bg-dark-800/60 animate-pulse", compact ? "w-6" : "w-20")} />
        ))}
      </div>
    );
  }

  return (
    <div className="flex items-center gap-2">
      {SERVICES.map(({ key, label, icon: Icon }) => {
        const ok = data?.checks?.[key]?.ok ?? false;
        return (
          <span
            key={key}
            title={ok ? `${label}: healthy` : `${label}: ${data?.checks?.[key]?.error || "down"}`}
            className={cn("badge", ok ? "badge-green" : "badge-red", compact && "!px-1.5")}
          >
            <Icon className="w-3 h-3" />
            {!compact && label}
            <span className={cn("w-1.5 h-1.5 rounded-full", ok ? "bg-success" : "bg-danger animate-pulse")} />
          </span>
        );
      })}
    </div>
  );
}
