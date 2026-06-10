import { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

export type StatTone = "primary" | "success" | "warning" | "danger" | "info" | "neutral";

const TONE_CLASSES: Record<StatTone, string> = {
  primary: "text-primary-400 bg-primary-500/10",
  success: "text-success bg-success/10",
  warning: "text-warning bg-warning/10",
  danger: "text-danger bg-danger/10",
  info: "text-info bg-info/10",
  neutral: "text-dark-300 bg-dark-700/40",
};

/**
 * Standard KPI tile — icon + uppercase label + big value.
 * `loading` renders a shimmer instead of a placeholder value.
 */
export function StatCard({
  label,
  value,
  icon: Icon,
  tone = "neutral",
  hint,
  loading = false,
  onClick,
}: {
  label: string;
  value: React.ReactNode;
  icon: LucideIcon;
  tone?: StatTone;
  hint?: string;
  loading?: boolean;
  onClick?: () => void;
}) {
  const Tag = onClick ? "button" : "div";
  return (
    <Tag
      onClick={onClick}
      className={cn("stat-card text-left w-full", onClick && "card-hover")}
    >
      <div className={cn("stat-icon flex-shrink-0", TONE_CLASSES[tone])}>
        <Icon className="w-5 h-5" />
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-[10px] uppercase tracking-wider font-medium text-dark-400">{label}</p>
        {loading ? (
          <div className="h-7 w-16 mt-1 bg-dark-700/40 rounded-lg animate-pulse" />
        ) : (
          <p className="text-2xl font-bold text-dark-100 tabular-nums leading-tight">{value}</p>
        )}
        {hint && !loading && <p className="text-xs text-dark-500 mt-0.5 truncate">{hint}</p>}
      </div>
    </Tag>
  );
}
