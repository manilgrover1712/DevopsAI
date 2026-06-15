"use client";

import { useState } from "react";
import { Reveal } from "@/components/ui/Reveal";
import { PricingCard } from "@/components/pricing/PricingCard";
import { plans, type BillingPeriod } from "@/content/pricing";
import { cn } from "@/lib/utils";

export function PricingPlans() {
  const [billing, setBilling] = useState<BillingPeriod>("monthly");

  return (
    <div>
      <Reveal>
        <BillingToggle value={billing} onChange={setBilling} />
      </Reveal>

      <div className="mt-12 grid items-start gap-5 lg:grid-cols-3">
        {plans.map((plan, i) => (
          <Reveal key={plan.id} delay={i * 0.06}>
            <PricingCard plan={plan} billing={billing} />
          </Reveal>
        ))}
      </div>
    </div>
  );
}

function BillingToggle({
  value,
  onChange,
}: {
  value: BillingPeriod;
  onChange: (v: BillingPeriod) => void;
}) {
  return (
    <div className="flex justify-center">
      <div className="relative inline-flex items-center rounded-full border border-dark-700/60 bg-dark-800/60 p-1">
        <span
          aria-hidden
          className={cn(
            "absolute inset-y-1 w-[calc(50%-0.25rem)] rounded-full bg-gradient-to-r from-primary-600 to-primary-500 shadow-lg shadow-primary-600/25 transition-transform duration-300 ease-out",
            value === "annual" && "translate-x-full",
          )}
        />
        <button
          type="button"
          onClick={() => onChange("monthly")}
          className={cn(
            "relative z-10 rounded-full px-5 py-2 text-sm font-medium transition-colors",
            value === "monthly" ? "text-white" : "text-dark-300 hover:text-dark-100",
          )}
        >
          Monthly
        </button>
        <button
          type="button"
          onClick={() => onChange("annual")}
          className={cn(
            "relative z-10 inline-flex items-center gap-2 rounded-full px-5 py-2 text-sm font-medium transition-colors",
            value === "annual" ? "text-white" : "text-dark-300 hover:text-dark-100",
          )}
        >
          Annual
          <span
            className={cn(
              "rounded-full px-1.5 py-0.5 text-[10px] font-semibold",
              value === "annual"
                ? "bg-white/20 text-white"
                : "bg-success/15 text-success",
            )}
          >
            -20%
          </span>
        </button>
      </div>
    </div>
  );
}
