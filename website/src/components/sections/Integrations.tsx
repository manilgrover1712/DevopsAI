import { Boxes, Cloud, Zap, Brain, Database, Server } from "lucide-react";
import { Container } from "@/components/ui/Container";
import { Reveal } from "@/components/ui/Reveal";

const integrationItems = [
  { name: "Kubernetes", note: "Workloads & logs", icon: Boxes, cls: "bg-info/10 text-info ring-info/20" },
  { name: "AWS", note: "Cost & IAM", icon: Cloud, cls: "bg-corange/10 text-corange ring-corange/20" },
  { name: "FastAPI", note: "Backend", icon: Zap, cls: "bg-success/10 text-success ring-success/20" },
  { name: "Ollama", note: "Local LLM", icon: Brain, cls: "bg-cpurple/10 text-cpurple ring-cpurple/20" },
  { name: "PostgreSQL", note: "System of record", icon: Database, cls: "bg-primary-500/10 text-primary-300 ring-primary-500/20" },
  { name: "Redis", note: "Task queue", icon: Server, cls: "bg-danger/10 text-danger ring-danger/20" },
];

export function Integrations() {
  return (
    <section className="py-14">
      <Container>
        <Reveal>
          <p className="text-center text-xs font-semibold uppercase tracking-widest text-dark-500">
            Works with the stack you already run
          </p>
        </Reveal>

        <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
          {integrationItems.map((it, i) => (
            <Reveal key={it.name} delay={i * 0.04}>
              <div className="flex items-center gap-2.5 rounded-xl border border-dark-700/60 bg-dark-800/50 px-4 py-2.5 transition-all duration-200 hover:-translate-y-0.5 hover:border-dark-600/70 hover:bg-dark-800 hover:shadow-lg hover:shadow-black/20">
                <span
                  className={`grid h-7 w-7 shrink-0 place-items-center rounded-lg ring-1 ring-inset ${it.cls}`}
                >
                  <it.icon className="h-3.5 w-3.5" />
                </span>
                <div className="flex items-baseline gap-1.5">
                  <span className="text-sm font-medium text-dark-200">{it.name}</span>
                  <span className="text-xs text-dark-600">{it.note}</span>
                </div>
              </div>
            </Reveal>
          ))}
        </div>
      </Container>
    </section>
  );
}
