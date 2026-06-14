import type { Metadata } from "next";
import { Check } from "lucide-react";
import { Container } from "@/components/ui/Container";
import { Reveal } from "@/components/ui/Reveal";
import { PageHeader } from "@/components/sections/PageHeader";
import { HowItWorks } from "@/components/sections/HowItWorks";
import { CTASection } from "@/components/sections/CTASection";
import { AssistantMock } from "@/components/sections/AssistantMock";
import { toneChip } from "@/components/ui/tones";
import { features } from "@/content/features";
import { buildMetadata } from "@/lib/metadata";
import { cn } from "@/lib/utils";

export const metadata: Metadata = buildMetadata({
  title: "Features",
  description:
    "Explore OpsPilot AI: an AI ops assistant, Kubernetes management, AWS cost intelligence, incident tracking, log analysis, monitoring, and security built in.",
  path: "/features",
});

export default function FeaturesPage() {
  return (
    <>
      <PageHeader
        eyebrow="Features"
        title="Everything you need to run infrastructure by conversation"
        description="OpsPilot pairs a careful, auditable AI assistant with the day-to-day tooling platform and SRE teams reach for most."
      />

      <div className="py-8">
        {features.map((feature, i) => {
          const Icon = feature.icon;
          const reversed = i % 2 === 1;
          return (
            <section
              key={feature.id}
              id={feature.id}
              className={cn("scroll-mt-24 py-14", i > 0 && "border-t border-dark-700/60")}
            >
              <Container>
                <div
                  className={cn(
                    "grid items-center gap-10 lg:grid-cols-2 lg:gap-16",
                    reversed && "lg:[&>*:first-child]:order-2",
                  )}
                >
                  <Reveal>
                    <div>
                      <span
                        className={cn(
                          "grid h-12 w-12 place-items-center rounded-xl ring-1 ring-inset",
                          toneChip[feature.tone],
                        )}
                      >
                        <Icon className="h-6 w-6" />
                      </span>
                      <h2 className="mt-5 text-2xl font-semibold tracking-tight text-dark-50 sm:text-3xl">
                        {feature.name}
                      </h2>
                      <p className="mt-1.5 text-lg font-medium text-primary-300">
                        {feature.tagline}
                      </p>
                      <p className="mt-4 text-[15px] leading-relaxed text-dark-400">
                        {feature.summary}
                      </p>
                      <ul className="mt-6 flex flex-col gap-3">
                        {feature.points.map((point) => (
                          <li key={point} className="flex items-start gap-2.5 text-sm text-dark-300">
                            <Check className="mt-0.5 h-4 w-4 shrink-0 text-primary-400" />
                            <span>{point}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </Reveal>

                  <Reveal delay={0.1}>
                    <FeatureVisual id={feature.id} />
                  </Reveal>
                </div>
              </Container>
            </section>
          );
        })}
      </div>

      <HowItWorks />
      <CTASection />
    </>
  );
}

function FeatureVisual({ id }: { id: string }) {
  if (id === "assistant") {
    return (
      <div className="relative">
        <div className="absolute -inset-4 -z-10 rounded-3xl bg-primary-600/10 blur-2xl" aria-hidden />
        <AssistantMock />
      </div>
    );
  }
  return (
    <div className="relative flex aspect-[4/3] items-center justify-center overflow-hidden rounded-2xl border border-dark-700/60 bg-dark-900/60">
      <div className="grid-bg absolute inset-0 opacity-40" aria-hidden />
      <div className="glow-primary pointer-events-none absolute inset-x-0 top-0 h-1/2" aria-hidden />
      <FeatureGlyph id={id} />
    </div>
  );
}

/** Lightweight, on-brand visual placeholders per feature. Swap for real screenshots later. */
function FeatureGlyph({ id }: { id: string }) {
  const labels: Record<string, string[]> = {
    kubernetes: ["api-7c9f", "Running", "web-2d1a", "Running", "worker-9b3", "Pending"],
    cost: ["EC2", "$1,204", "S3", "$318", "RDS", "$642"],
    incidents: ["#142 · API latency", "Investigating", "#141 · 5xx spike", "Resolved"],
    logs: ["ERROR connection reset", "WARN retry 3/5", "INFO recovered"],
    monitoring: ["api.opspilot.ai", "200 · 142ms", "app.opspilot.ai", "200 · 98ms"],
    security: ["admin", "viewer", "audit.log", "encrypted"],
  };
  const rows = labels[id] ?? [];
  return (
    <div className="relative w-[78%] rounded-xl border border-dark-700/60 bg-dark-950/80 p-4 font-mono text-[12.5px] shadow-xl shadow-black/40">
      {Array.from({ length: Math.ceil(rows.length / 2) }).map((_, r) => (
        <div key={r} className="flex items-center justify-between border-b border-dark-800 py-2 last:border-0">
          <span className="text-dark-300">{rows[r * 2]}</span>
          <span className="text-primary-300">{rows[r * 2 + 1]}</span>
        </div>
      ))}
    </div>
  );
}
