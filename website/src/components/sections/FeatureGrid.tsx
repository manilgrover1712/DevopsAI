import { Container } from "@/components/ui/Container";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { Reveal } from "@/components/ui/Reveal";
import { FeatureCard } from "@/components/feature/FeatureCard";
import { homeFeatures } from "@/content/features";

export function FeatureGrid() {
  return (
    <section className="py-20 sm:py-24">
      <Container>
        <Reveal>
          <SectionHeading
            eyebrow="Everything in one place"
            title="One console for the whole ops loop"
            description="OpsPilot brings your clusters, cloud spend, incidents, and uptime under a single AI-native interface — so you stop stitching together six tabs to answer one question."
          />
        </Reveal>

        <div className="mt-14 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {homeFeatures.map((feature, i) => (
            <Reveal key={feature.id} delay={(i % 3) * 0.06}>
              <FeatureCard feature={feature} />
            </Reveal>
          ))}
        </div>
      </Container>
    </section>
  );
}
