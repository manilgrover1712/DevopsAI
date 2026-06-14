import { Container } from "@/components/ui/Container";
import { Reveal } from "@/components/ui/Reveal";
import { heroStats } from "@/content/stats";

export function StatsBar() {
  return (
    <section className="border-y border-dark-700/60 bg-dark-900/40">
      <Container className="py-10">
        <dl className="grid grid-cols-2 gap-6 sm:grid-cols-4">
          {heroStats.map((stat, i) => (
            <Reveal key={stat.label} delay={i * 0.05}>
              <div className="flex flex-col items-center text-center">
                <dt className="sr-only">{stat.label}</dt>
                <dd className="text-3xl font-semibold tracking-tight text-dark-50 sm:text-4xl">
                  {stat.value}
                </dd>
                <p className="mt-1 text-sm text-dark-500">{stat.label}</p>
              </div>
            </Reveal>
          ))}
        </dl>
      </Container>
    </section>
  );
}
