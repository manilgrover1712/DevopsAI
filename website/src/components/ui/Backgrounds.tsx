import { cn } from "@/lib/utils";

/** Faint line grid with a radial fade — used behind hero/CTA sections. */
export function GridBackground({ className }: { className?: string }) {
  return (
    <div
      aria-hidden
      className={cn("pointer-events-none absolute inset-0 overflow-hidden", className)}
    >
      <div
        className="grid-bg absolute inset-0 opacity-60"
        style={{
          maskImage: "radial-gradient(70% 60% at 50% 0%, black, transparent)",
          WebkitMaskImage: "radial-gradient(70% 60% at 50% 0%, black, transparent)",
        }}
      />
    </div>
  );
}

/** Slow-floating indigo orbs — ported from the product login hero. */
export function GradientOrbs({ className }: { className?: string }) {
  return (
    <div aria-hidden className={cn("pointer-events-none absolute inset-0 overflow-hidden", className)}>
      <div
        className="absolute -left-24 top-[-6rem] h-72 w-72 rounded-full bg-primary-600/25 blur-3xl"
        style={{ animation: "floatOrb 13s ease-in-out infinite" }}
      />
      <div
        className="absolute right-[-4rem] top-24 h-80 w-80 rounded-full bg-primary-500/15 blur-3xl"
        style={{ animation: "floatOrb 17s ease-in-out infinite reverse" }}
      />
      <div
        className="absolute bottom-[-8rem] left-1/3 h-72 w-72 rounded-full bg-primary-700/20 blur-3xl"
        style={{ animation: "floatOrb 19s ease-in-out infinite" }}
      />
    </div>
  );
}
