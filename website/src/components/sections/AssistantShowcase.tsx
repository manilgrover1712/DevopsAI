import { MessageSquare, ShieldCheck, ScrollText, Sparkles } from "lucide-react";
import { Container } from "@/components/ui/Container";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { Reveal } from "@/components/ui/Reveal";
import { AssistantMock } from "./AssistantMock";

const highlights = [
  {
    icon: MessageSquare,
    title: "Natural language in",
    body: "Ask for what you want — “restart the web pods”, “scale api to 5”. No flags, no memorized syntax.",
  },
  {
    icon: ShieldCheck,
    title: "Confirm before execute",
    body: "OpsPilot proposes the exact change and waits for your approval. Nothing touches production by surprise.",
  },
  {
    icon: ScrollText,
    title: "Audited every time",
    body: "Each approved action writes an audit-log line attributed to you. There's always an answer to “who did that”.",
  },
  {
    icon: Sparkles,
    title: "Grounded in your history",
    body: "Retrieval over your past ops Q&A means answers reflect your real environment, not generic guesses.",
  },
];

export function AssistantShowcase() {
  return (
    <section className="relative overflow-hidden border-y border-dark-700/60 bg-dark-900/40 py-20 sm:py-24">
      <Container className="relative">
        <div className="grid items-center gap-12 lg:grid-cols-2 lg:gap-16">
          <Reveal>
            <SectionHeading
              align="left"
              eyebrow="The assistant"
              title="An AI that can act — without the blast radius"
              description="The hard part of AI in operations isn't talking, it's touching production safely. OpsPilot splits intent from execution so you keep the speed of conversation and the control of change management."
            />
            <ul className="mt-9 grid gap-x-8 gap-y-6 sm:grid-cols-2">
              {highlights.map((h) => (
                <li key={h.title} className="flex flex-col gap-2">
                  <span className="inline-flex items-center gap-2 text-[15px] font-semibold text-dark-100">
                    <h.icon className="h-4 w-4 text-primary-400" />
                    {h.title}
                  </span>
                  <p className="text-sm leading-relaxed text-dark-400">{h.body}</p>
                </li>
              ))}
            </ul>
          </Reveal>

          <Reveal delay={0.1}>
            <div className="relative">
              <div className="absolute -inset-4 -z-10 rounded-3xl bg-primary-600/10 blur-2xl" aria-hidden />
              <AssistantMock />
            </div>
          </Reveal>
        </div>
      </Container>
    </section>
  );
}
