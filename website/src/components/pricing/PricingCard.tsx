import { Check } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { cn } from "@/lib/utils";
import type { Plan } from "@/content/pricing";

export function PricingCard({ plan, compact = false }: { plan: Plan; compact?: boolean }) {
  return (
    <div
      className={cn(
        "relative flex h-full flex-col rounded-2xl border p-7",
        plan.highlighted
          ? "border-primary-500/50 bg-dark-800/80 shadow-xl shadow-primary-600/10 ring-1 ring-primary-500/30"
          : "border-dark-700/60 bg-dark-800/40",
      )}
    >
      {plan.badge ? (
        <div className="absolute -top-3 left-7">
          <Badge tone="primary">{plan.badge}</Badge>
        </div>
      ) : null}

      <h3 className="text-lg font-semibold tracking-tight text-dark-50">{plan.name}</h3>
      <div className="mt-3 flex items-baseline gap-1.5">
        <span className="text-4xl font-semibold tracking-tight text-dark-50">{plan.price}</span>
        {plan.period ? <span className="text-sm text-dark-500">{plan.period}</span> : null}
      </div>
      <p className="mt-3 text-sm leading-relaxed text-dark-400">{plan.description}</p>

      <Button
        href={plan.cta.href}
        variant={plan.highlighted ? "primary" : "secondary"}
        className="mt-6 w-full"
      >
        {plan.cta.label}
      </Button>

      {!compact ? (
        <ul className="mt-7 flex flex-col gap-3 border-t border-dark-700/60 pt-7">
          {plan.features.map((f) => (
            <li key={f} className="flex items-start gap-2.5 text-sm text-dark-300">
              <Check className="mt-0.5 h-4 w-4 shrink-0 text-primary-400" />
              <span>{f}</span>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
