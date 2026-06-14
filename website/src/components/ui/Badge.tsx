import { cn } from "@/lib/utils";

type Tone = "primary" | "success" | "warning" | "danger" | "info" | "purple" | "cyan" | "gray";

const tones: Record<Tone, string> = {
  primary: "bg-primary-500/10 text-primary-300 border-primary-500/25",
  success: "bg-success/15 text-success border-success/25",
  warning: "bg-warning/15 text-warning border-warning/25",
  danger: "bg-danger/15 text-danger border-danger/25",
  info: "bg-info/15 text-info border-info/25",
  purple: "bg-cpurple/15 text-cpurple border-cpurple/25",
  cyan: "bg-ccyan/15 text-ccyan border-ccyan/25",
  gray: "bg-dark-600/30 text-dark-400 border-dark-600/30",
};

export function Badge({
  tone = "primary",
  className,
  children,
}: {
  tone?: Tone;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium",
        tones[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}
