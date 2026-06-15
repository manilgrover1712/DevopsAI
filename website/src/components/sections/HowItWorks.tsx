import { Plug, MessageSquare, PlayCircle } from "lucide-react";
import { Container } from "@/components/ui/Container";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { Reveal } from "@/components/ui/Reveal";

const steps = [
  {
    icon: Plug,
    step: "01",
    title: "Connect",
    body: "Point OpsPilot at a Kubernetes cluster and, optionally, your AWS account. Credentials are encrypted at rest — or use a read-only profile.",
  },
  {
    icon: MessageSquare,
    step: "02",
    title: "Ask",
    body: "Ask anything in plain English — health, logs, cost, root cause. The assistant answers, grounded in your live environment and history.",
  },
  {
    icon: PlayCircle,
    step: "03",
    title: "Act",
    body: "When you want a change, OpsPilot proposes it, you confirm, and it executes — writing an audit-log line for every action.",
  },
];

export function HowItWorks() {
  return (
    <section className="py-20 sm:py-24">
      <Container>
        <Reveal>
          <SectionHeading
            eyebrow="How it works"
            title="From question to action in three steps"
            description="No rip-and-replace. OpsPilot sits on top of the infrastructure you already run."
          />
        </Reveal>

        <div className="relative mt-16">
          {/* Gradient connector line between steps — desktop only */}
          <div
            aria-hidden
            className="pointer-events-none absolute inset-x-[5%] top-[3.25rem] hidden h-px md:block"
            style={{
              background:
                "linear-gradient(90deg, transparent, rgba(99,102,241,0.35) 20%, rgba(99,102,241,0.35) 80%, transparent)",
            }}
          />

          <div className="grid gap-6 md:grid-cols-3">
            {steps.map((s, i) => (
              <Reveal key={s.step} delay={i * 0.08}>
                <div className="relative h-full rounded-2xl border border-dark-700/60 bg-dark-800/50 p-7 transition-all duration-300 hover:border-primary-500/20 hover:shadow-[0_4px_24px_-6px_rgba(99,102,241,0.2)]">
                  <div className="flex items-center justify-between">
                    <span className="relative grid h-12 w-12 place-items-center rounded-xl bg-primary-500/15 text-primary-300 ring-1 ring-inset ring-primary-500/20">
                      <s.icon className="h-5 w-5" />
                      {/* Subtle pulse ring */}
                      <span className="absolute inset-0 rounded-xl ring-1 ring-primary-400/0 transition-all duration-300 group-hover:ring-primary-400/30" />
                    </span>
                    <span className="text-2xl font-black tabular-nums text-dark-800">
                      {s.step}
                    </span>
                  </div>
                  <h3 className="mt-5 text-lg font-semibold tracking-tight text-dark-50">
                    {s.title}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-dark-400">{s.body}</p>
                </div>
              </Reveal>
            ))}
          </div>
        </div>
      </Container>
    </section>
  );
}
