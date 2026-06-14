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

        <div className="relative mt-16 grid gap-6 md:grid-cols-3">
          {steps.map((s, i) => (
            <Reveal key={s.step} delay={i * 0.08}>
              <div className="relative h-full rounded-2xl border border-dark-700/60 bg-dark-800/50 p-7">
                <div className="flex items-center justify-between">
                  <span className="grid h-12 w-12 place-items-center rounded-xl bg-primary-500/15 text-primary-300 ring-1 ring-inset ring-primary-500/20">
                    <s.icon className="h-5 w-5" />
                  </span>
                  <span className="text-sm font-semibold tabular-nums text-dark-700">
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
      </Container>
    </section>
  );
}
