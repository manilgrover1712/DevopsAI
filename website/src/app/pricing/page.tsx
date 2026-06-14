import type { Metadata } from "next";
import { Check, Minus } from "lucide-react";
import { Container } from "@/components/ui/Container";
import { Reveal } from "@/components/ui/Reveal";
import { PageHeader } from "@/components/sections/PageHeader";
import { FAQ } from "@/components/sections/FAQ";
import { CTASection } from "@/components/sections/CTASection";
import { PricingCard } from "@/components/pricing/PricingCard";
import { plans, featureMatrix } from "@/content/pricing";
import { buildMetadata } from "@/lib/metadata";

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

      <section className="pb-8">
        <Container>
          <div className="grid items-start gap-5 lg:grid-cols-3">
            {plans.map((plan, i) => (
              <Reveal key={plan.id} delay={i * 0.06}>
                <PricingCard plan={plan} />
              </Reveal>
            ))}
          </div>
        </Container>
      </section>

      <section className="py-16">
        <Container>
          <Reveal>
            <h2 className="text-center text-2xl font-semibold tracking-tight text-dark-50">
              Compare plans
            </h2>
          </Reveal>

          <Reveal delay={0.06}>
            <div className="mt-10 overflow-x-auto">
              <table className="w-full min-w-[640px] border-separate border-spacing-0 text-left text-sm">
                <thead>
                  <tr>
                    <th className="w-2/5 pb-4 pl-4 text-xs font-semibold uppercase tracking-wider text-dark-500">
                      Feature
                    </th>
                    {plans.map((p) => (
                      <th
                        key={p.id}
                        className="pb-4 text-center text-sm font-semibold text-dark-100"
                      >
                        {p.name}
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
        <td
          colSpan={4}
          className="bg-dark-900/40 px-4 py-2.5 text-xs font-semibold uppercase tracking-wider text-primary-300"
        >
          {title}
        </td>
      </tr>
      {rows.map((row) => (
        <tr key={row.label} className="border-b border-dark-800">
          <td className="border-b border-dark-800 py-3.5 pl-4 text-dark-300">{row.label}</td>
          {row.values.map((v, i) => (
            <td key={i} className="border-b border-dark-800 py-3.5 text-center">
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
