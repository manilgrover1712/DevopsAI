import type { Metadata } from "next";
import { Check, Minus } from "lucide-react";
import { Container } from "@/components/ui/Container";
import { Reveal } from "@/components/ui/Reveal";
import { PageHeader } from "@/components/sections/PageHeader";
import { FAQ } from "@/components/sections/FAQ";
import { CTASection } from "@/components/sections/CTASection";
import { PricingPlans } from "@/components/pricing/PricingPlans";
import { plans, featureMatrix, pricingValueProps } from "@/content/pricing";
import { buildMetadata } from "@/lib/metadata";
import { cn } from "@/lib/utils";

export const metadata: Metadata = buildMetadata({
  title: "Pricing",
  description:
    "Simple, scalable pricing for OpsPilot AI. Start free during the beta, then move to Team or Enterprise as your infrastructure grows.",
  path: "/pricing",
});

export default function PricingPage() {
  return (
    <>
      <PageHeader
        eyebrow="Pricing"
        title="Pricing that scales with your infrastructure"
        description="Start free during the beta. Upgrade when your team and your clusters do. Self-hosting available on every tier; air-gapped on Enterprise."
      />

      <section className="pb-4">
        <Container>
          <Reveal>
            <ul className="mx-auto flex max-w-3xl flex-wrap items-center justify-center gap-x-6 gap-y-2">
              {pricingValueProps.map((prop) => (
                <li key={prop} className="flex items-center gap-1.5 text-sm text-dark-400">
                  <Check className="h-4 w-4 text-success" />
                  {prop}
                </li>
              ))}
            </ul>
          </Reveal>
        </Container>
      </section>

      <section className="py-10">
        <Container>
          <PricingPlans />
        </Container>
      </section>

      <section className="py-16">
        <Container>
          <Reveal>
            <h2 className="text-center text-2xl font-semibold tracking-tight text-dark-50 sm:text-3xl">
              Compare every plan
            </h2>
            <p className="mx-auto mt-3 max-w-xl text-pretty text-center text-dark-400">
              The full breakdown of what&apos;s included at each tier.
            </p>
          </Reveal>

          <Reveal delay={0.06}>
            <div className="mt-10 overflow-x-auto">
              <table className="w-full min-w-[680px] border-separate border-spacing-0 text-left text-sm">
                <thead>
                  <tr>
                    <th className="w-2/5 pb-4 pl-4 align-bottom text-xs font-semibold uppercase tracking-wider text-dark-500">
                      Feature
                    </th>
                    {plans.map((p) => (
                      <th
                        key={p.id}
                        className={cn(
                          "px-2 pb-4 text-center align-bottom",
                          p.highlighted && "rounded-t-xl bg-primary-500/[0.07]",
                        )}
                      >
                        <span className="block text-sm font-semibold text-dark-100">{p.name}</span>
                        <span className="mt-0.5 block text-xs font-normal text-dark-500">
                          {p.price}
                          {p.period ? ` · ${p.period.replace("per user / month", "/ user")}` : ""}
                        </span>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {featureMatrix.groups.map((group) => (
                    <FragmentGroup key={group.title} title={group.title} rows={group.rows} />
                  ))}
                </tbody>
              </table>
            </div>
          </Reveal>
        </Container>
      </section>

      <FAQ />
      <CTASection title="Ready when you are" />
    </>
  );
}

function FragmentGroup({
  title,
  rows,
}: {
  title: string;
  rows: { label: string; values: (string | boolean)[] }[];
}) {
  return (
    <>
      <tr>
        <td className="bg-dark-900/40 px-4 py-2.5 text-xs font-semibold uppercase tracking-wider text-primary-300">
          {title}
        </td>
        <td className="bg-dark-900/40" />
        <td className="bg-primary-500/[0.07]" />
        <td className="bg-dark-900/40" />
      </tr>
      {rows.map((row) => (
        <tr key={row.label}>
          <td className="border-b border-dark-800 py-3.5 pl-4 text-dark-300">{row.label}</td>
          {row.values.map((v, i) => (
            <td
              key={i}
              className={cn(
                "border-b border-dark-800 px-2 py-3.5 text-center",
                i === 1 && "bg-primary-500/[0.07]",
              )}
            >
              <Cell value={v} />
            </td>
          ))}
        </tr>
      ))}
    </>
  );
}

function Cell({ value }: { value: string | boolean }) {
  if (value === true) {
    return <Check className="mx-auto h-5 w-5 text-primary-400" aria-label="Included" />;
  }
  if (value === false) {
    return <Minus className="mx-auto h-4 w-4 text-dark-600" aria-label="Not included" />;
  }
  return <span className="text-dark-200">{value}</span>;
}
