import type { Metadata } from "next";
import { Container } from "@/components/ui/Container";
import { Reveal } from "@/components/ui/Reveal";
import { PageHeader } from "@/components/sections/PageHeader";
import { CTASection } from "@/components/sections/CTASection";
import { buildMetadata } from "@/lib/metadata";
import { Target, Users, ShieldCheck } from "lucide-react";

export const metadata: Metadata = buildMetadata({
  title: "About",
  description:
    "Why OpsPilot AI exists: to make infrastructure operations conversational, safe, and auditable for platform and SRE teams.",
  path: "/about",
});

const values = [
  {
    icon: Target,
    title: "Conversational, not cryptic",
    body: "Operating infrastructure shouldn't require memorizing flags. The right interface is a conversation grounded in your real environment.",
  },
  {
    icon: ShieldCheck,
    title: "Safe by construction",
    body: "AI should accelerate ops, not gamble with production. Propose, confirm, execute, audit — every time, no exceptions.",
  },
  {
    icon: Users,
    title: "Built for teams on call",
    body: "The people who get paged deserve tools that respect their time and their judgment. OpsPilot keeps the human in the loop.",
  },
];

export default function AboutPage() {
  return (
    <>
      <PageHeader
        eyebrow="About"
        title="Make infrastructure operations conversational, safe, and auditable"
        description="OpsPilot AI started from a simple frustration: too much operational knowledge lives in people's heads, and too many tools force a choice between speed and safety."
      />

      <section className="py-12">
        <Container size="narrow">
          <Reveal>
            <div className="prose-docs">
              <h2>The problem</h2>
              <p>
                Running modern infrastructure means juggling Kubernetes, a cloud bill that&apos;s hard
                to read, noisy logs, and incidents that always seem to arrive at the worst time. The
                knowledge to navigate it — the right command, where the spend hides, which service is
                flaky — is scattered across people and runbooks.
              </p>
              <p>
                Meanwhile, the first wave of AI tooling offered two bad options: assistants that can
                only talk, or agents you have to trust blindly with production credentials. Neither
                is good enough for the systems your business runs on.
              </p>
              <h2>Our approach</h2>
              <p>
                OpsPilot makes operations conversational without giving up control. You ask in plain
                English; for anything that changes state, OpsPilot proposes the exact action, waits
                for your confirmation, executes it, and records an audit-log line. It runs on a local
                LLM via Ollama, so your prompts and infrastructure context can stay inside your own
                network.
              </p>
              <p>
                The result is a copilot that feels as fast as a teammate and as careful as a
                change-control process — built for the platform, DevOps, and SRE teams who keep
                everything running.
              </p>
            </div>
          </Reveal>
        </Container>
      </section>

      <section className="py-14">
        <Container>
          <div className="grid gap-5 md:grid-cols-3">
            {values.map((v, i) => (
              <Reveal key={v.title} delay={i * 0.07}>
                <div className="h-full rounded-2xl border border-dark-700/60 bg-dark-800/50 p-6">
                  <span className="grid h-11 w-11 place-items-center rounded-xl bg-primary-500/15 text-primary-300 ring-1 ring-inset ring-primary-500/20">
                    <v.icon className="h-5 w-5" />
                  </span>
                  <h3 className="mt-5 text-lg font-semibold tracking-tight text-dark-50">
                    {v.title}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-dark-400">{v.body}</p>
                </div>
              </Reveal>
            ))}
          </div>
        </Container>
      </section>

      <CTASection />
    </>
  );
}
