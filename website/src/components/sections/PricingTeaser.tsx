import { ArrowRight } from "lucide-react";
import { Container } from "@/components/ui/Container";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { Reveal } from "@/components/ui/Reveal";
import { PricingCard } from "@/components/pricing/PricingCard";
import { plans } from "@/content/pricing";

export function PricingTeaser() {
  return (
    <section className="border-y border-dark-700/60 bg-dark-900/40 py-20 sm:py-24">
      <Container>
        <Reveal>
          <SectionHeading
            eyebrow="Pricing"
            title="Pricing that scales with your infrastructure"
            description="Start free during the beta. Move up when your team and your clusters do."
          />
        </Reveal>

        <div className="mt-14 grid items-start gap-5 lg:grid-cols-3">
          {plans.map((plan, i) => (
            <Reveal key={plan.id} delay={i * 0.06}>
              <PricingCard plan={plan} />
            </Reveal>
          ))}
        </div>

        <Reveal>
          <div className="mt-10 text-center">
            <a
              href="/pricing"
              className="inline-flex items-center gap-1.5 text-sm font-medium text-primary-300 transition-colors hover:text-primary-200"
            >
              Compare all features
              <ArrowRight className="h-4 w-4" />
            </a>
          </div>
        </Reveal>
      </Container>
    </section>
  );
}
