import { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { severityDotClass } from "@/lib/severity";

/**
 * Standard filter pill / tab used for severity tabs, status filters, resource tabs.
 * One consistent style across logs, incidents, and kubernetes.
 */
export function FilterPill({
  label,
  count,
  active,
  onClick,
  tone,
  icon: Icon,
}: {
  label: string;
  count?: number;
  active: boolean;
  onClick: () => void;
  /** Optional severity tone — renders a colored dot next to the label. */
  tone?: string;
  icon?: LucideIcon;
}) {
  return (
    <button
      onClick={onClick}
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium border transition-colors whitespace-nowrap",
        active
          ? "bg-primary-500/15 text-primary-300 border-primary-500/30"
          : "text-dark-400 hover:text-dark-200 border-dark-700/40 hover:border-dark-600/60 bg-dark-900/30"
      )}
    >
      {Icon && <Icon className="w-3.5 h-3.5" />}
      {tone && <span className={cn("w-1.5 h-1.5 rounded-full", severityDotClass(tone))} />}
      {label}
      {count !== undefined && (
        <span
          className={cn(
            "tabular-nums text-[10px] px-1.5 py-0.5 rounded-full leading-none",
            active ? "bg-primary-500/20 text-primary-200" : "bg-dark-800/80 text-dark-400"
          )}
        >
          {count}
        </span>
      )}
    </button>
  );
}
