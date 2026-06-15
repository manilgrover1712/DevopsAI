import { Check, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { cn } from "@/lib/utils";
import type { Plan, BillingPeriod } from "@/content/pricing";

export function PricingCard({
  plan,
  billing = "monthly",
  compact = false,
}: {
  plan: Plan;
  billing?: BillingPeriod;
  compact?: boolean;
}) {
  const Icon = plan.icon;
  const useAnnual = billing === "annual" && Boolean(plan.priceAnnual);
  const price = useAnnual ? plan.priceAnnual! : plan.price;
  const period = useAnnual ? plan.periodAnnual : plan.period;

  return (
    <div
      className={cn(
        "relative flex h-full flex-col rounded-2xl border p-7 transition-all duration-200",
        plan.highlighted
          ? "border-primary-500/50 bg-dark-800/80 shadow-xl shadow-primary-600/15 ring-1 ring-primary-500/30"
          : "border-dark-700/60 bg-dark-800/40 hover:border-dark-600/70 hover:bg-dark-800/60",
      )}
    >
      {plan.highlighted ? (
        <span
          aria-hidden
          className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-primary-400/70 to-transparent"
        />
      ) : null}

      {plan.badge ? (
        <div className="absolute -top-3 left-1/2 -translate-x-1/2">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-primary-600 to-primary-500 px-3 py-1 text-xs font-semibold text-white shadow-lg shadow-primary-600/30">
            <Sparkles className="h-3.5 w-3.5" />
            {plan.badge}
          </span>
        </div>
      ) : null}

      <div className="flex items-center gap-3">
        <span
          className={cn(
            "grid h-10 w-10 place-items-center rounded-xl ring-1 ring-inset",
            plan.highlighted
              ? "bg-primary-500/20 text-primary-200 ring-primary-500/30"
              : "bg-dark-700/40 text-dark-300 ring-dark-700/60",
          )}
        >
          <Icon className="h-5 w-5" />
        </span>
        <div>
          <h3 className="text-lg font-semibold tracking-tight text-dark-50">{plan.name}</h3>
          <p className="text-xs text-dark-500">{plan.tagline}</p>
        </div>
      </div>

      <div className="mt-6 flex items-baseline gap-1.5">
        <span className="text-4xl font-semibold tracking-tight text-dark-50">{price}</span>
        {period ? <span className="text-sm text-dark-500">{period}</span> : null}
      </div>
      <div className="mt-1.5 h-4">
        {useAnnual && plan.annualSave ? (
          <span className="text-xs font-medium text-success">{plan.annualSave}</span>
        ) : null}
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
        <div className="mt-7 border-t border-dark-700/60 pt-6">
          <p className="text-xs font-semibold uppercase tracking-wider text-dark-500">
            {plan.featuresLabel}
          </p>
          <ul className="mt-4 flex flex-col gap-3">
            {plan.features.map((f) => (
              <li key={f} className="flex items-start gap-2.5 text-sm text-dark-300">
                <span
                  className={cn(
                    "mt-0.5 grid h-4 w-4 shrink-0 place-items-center rounded-full",
                    plan.highlighted ? "bg-primary-500/20" : "bg-dark-700/50",
                  )}
                >
                  <Check className="h-3 w-3 text-primary-300" />
                </span>
                <span>{f}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
