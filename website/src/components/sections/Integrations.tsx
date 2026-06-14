import { Container } from "@/components/ui/Container";
import { integrations } from "@/content/stats";

export function Integrations() {
  return (
    <section className="py-14">
      <Container>
        <p className="text-center text-sm font-medium uppercase tracking-wider text-dark-500">
          Works with the stack you already run
        </p>
        <div className="mt-7 flex flex-wrap items-center justify-center gap-x-10 gap-y-5">
          {integrations.map((it) => (
            <div key={it.name} className="flex items-baseline gap-2">
              <span className="text-lg font-semibold tracking-tight text-dark-200">
                {it.name}
              </span>
              <span className="text-xs text-dark-600">{it.note}</span>
            </div>
          ))}
        </div>
      </Container>
    </section>
  );
}
