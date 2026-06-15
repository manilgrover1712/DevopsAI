import { Container } from "@/components/ui/Container";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { Reveal } from "@/components/ui/Reveal";
import { testimonials } from "@/content/testimonials";

const toneAccents = [
  "from-primary-500/30 to-primary-700/30 border-l-primary-500/40",
  "from-ccyan/20 to-primary-500/20 border-l-ccyan/40",
  "from-cpurple/20 to-primary-600/20 border-l-cpurple/40",
];

function Stars() {
  return (
    <div className="flex items-center gap-0.5" aria-label="5 out of 5 stars">
      {Array.from({ length: 5 }).map((_, i) => (
        <svg key={i} className="h-4 w-4 fill-warning text-warning" viewBox="0 0 20 20">
          <path d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 00.951-.69l1.07-3.292z" />
        </svg>
      ))}
    </div>
  );
}

export function Testimonials() {
  return (
    <section className="py-20 sm:py-24">
      <Container>
        <Reveal>
          <SectionHeading
            eyebrow="What teams say"
            title={
              <>
                Loved by the people{" "}
                <span className="bg-gradient-to-r from-warning via-corange to-warning bg-clip-text text-transparent">
                  on call
                </span>
              </>
            }
            description="Real feedback from engineers who rely on OpsPilot during incidents, not just demos."
          />
        </Reveal>

        <div className="mt-14 grid gap-5 md:grid-cols-3">
          {testimonials.map((t, i) => (
            <Reveal key={t.name} delay={i * 0.07}>
              <figure
                className={`flex h-full flex-col rounded-2xl border border-dark-700/60 border-l-2 bg-dark-800/50 p-6 transition-all duration-300 hover:-translate-y-1 hover:bg-dark-800 hover:shadow-[0_8px_32px_-8px_rgba(0,0,0,0.5)] ${toneAccents[i]}`}
              >
                <Stars />
                <blockquote className="mt-4 flex-1 text-[15px] leading-relaxed text-dark-200">
                  &ldquo;{t.quote}&rdquo;
                </blockquote>
                <figcaption className="mt-6 flex items-center gap-3 border-t border-dark-700/40 pt-4">
                  <span
                    className={`grid h-10 w-10 shrink-0 place-items-center rounded-full bg-gradient-to-br text-sm font-bold text-white ${toneAccents[i].split(" ").slice(0, 2).join(" ")}`}
                  >
                    {t.initials}
                  </span>
                  <span>
                    <span className="block text-sm font-semibold text-dark-100">{t.name}</span>
                    <span className="block text-xs text-dark-500">{t.role}</span>
                  </span>
                </figcaption>
              </figure>
            </Reveal>
          ))}
        </div>
      </Container>
    </section>
  );
}
