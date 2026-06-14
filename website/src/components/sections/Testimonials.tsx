import { Quote } from "lucide-react";
import { Container } from "@/components/ui/Container";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { Reveal } from "@/components/ui/Reveal";
import { testimonials } from "@/content/testimonials";

export function Testimonials() {
  return (
    <section className="py-20 sm:py-24">
      <Container>
        <Reveal>
          <SectionHeading
            eyebrow="What teams say"
            title="Loved by the people on call"
          />
        </Reveal>

        <div className="mt-14 grid gap-5 md:grid-cols-3">
          {testimonials.map((t, i) => (
            <Reveal key={t.name} delay={i * 0.07}>
              <figure className="flex h-full flex-col rounded-2xl border border-dark-700/60 bg-dark-800/50 p-6">
                <Quote className="h-7 w-7 text-primary-500/40" />
                <blockquote className="mt-4 flex-1 text-[15px] leading-relaxed text-dark-200">
                  “{t.quote}”
                </blockquote>
                <figcaption className="mt-6 flex items-center gap-3">
                  <span className="grid h-10 w-10 place-items-center rounded-full bg-gradient-to-br from-primary-500/30 to-primary-700/30 text-sm font-semibold text-primary-200">
                    {t.initials}
                  </span>
                  <span>
                    <span className="block text-sm font-medium text-dark-100">{t.name}</span>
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
