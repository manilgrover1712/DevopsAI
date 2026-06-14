import type { Tone } from "@/content/features";

/** Icon chip styling per accent tone — mirrors the product's stat-icon tinting. */
export const toneChip: Record<Tone, string> = {
  primary: "bg-primary-500/15 text-primary-300 ring-primary-500/20",
  success: "bg-success/15 text-success ring-success/20",
  warning: "bg-warning/15 text-warning ring-warning/20",
  danger: "bg-danger/15 text-danger ring-danger/20",
  info: "bg-info/15 text-info ring-info/20",
  purple: "bg-cpurple/15 text-cpurple ring-cpurple/20",
  cyan: "bg-ccyan/15 text-ccyan ring-ccyan/20",
};
