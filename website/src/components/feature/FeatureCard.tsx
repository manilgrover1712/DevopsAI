import { cn } from "@/lib/utils";
import { toneChip } from "@/components/ui/tones";
import type { Feature } from "@/content/features";

export function FeatureCard({ feature }: { feature: Feature }) {
  const Icon = feature.icon;
  return (
    <div className="group h-full rounded-2xl border border-dark-700/60 bg-dark-800/50 p-6 transition-all duration-300 hover:-translate-y-1 hover:border-primary-500/25 hover:bg-dark-800 hover:shadow-[0_8px_32px_-8px_rgba(99,102,241,0.28)]">
      <span
        className={cn(
          "grid h-11 w-11 place-items-center rounded-xl ring-1 ring-inset transition-transform duration-200 group-hover:scale-105",
          toneChip[feature.tone],
        )}
      >
        <Icon className="h-5 w-5" />
      </span>
      <h3 className="mt-5 text-lg font-semibold tracking-tight text-dark-50">{feature.name}</h3>
      <p className="mt-1 text-sm font-medium text-dark-300">{feature.tagline}</p>
      <p className="mt-2.5 text-sm leading-relaxed text-dark-400">{feature.summary}</p>
    </div>
  );
}
