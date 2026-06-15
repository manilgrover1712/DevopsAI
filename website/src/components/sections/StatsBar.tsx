import { Container } from "@/components/ui/Container";
import { Reveal } from "@/components/ui/Reveal";
import { heroStats } from "@/content/stats";

const statColors = [
  "from-primary-300 to-primary-500",
  "from-ccyan to-primary-400",
  "from-cpurple to-primary-400",
  "from-success to-ccyan",
];

export function StatsBar() {
  return (
    <section className="border-y border-dark-700/60 bg-dark-900/40">
      <Container className="py-12">
        <dl className="grid grid-cols-2 gap-y-10 gap-x-6 sm:grid-cols-4">
          {heroStats.map((stat, i) => (
            <Reveal key={stat.label} delay={i * 0.05}>
              <div className="flex flex-col items-center text-center">
                <dt className="sr-only">{stat.label}</dt>
                <dd
                  className={`bg-gradient-to-r bg-clip-text text-4xl font-black tracking-tight text-transparent sm:text-5xl ${statColors[i]}`}
                >
                  {stat.value}
                </dd>
                <p className="mt-1.5 text-sm text-dark-500">{stat.label}</p>
              </div>
            </Reveal>
          ))}
        </dl>
      </Container>
    </section>
  );
}
