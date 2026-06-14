import { Container } from "@/components/ui/Container";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { Reveal } from "@/components/ui/Reveal";
import { Accordion } from "@/components/ui/Accordion";
import { faqs } from "@/content/faq";

export function FAQ({ items = faqs }: { items?: typeof faqs }) {
  return (
    <section className="py-20 sm:py-24">
      <Container size="narrow">
        <Reveal>
          <SectionHeading eyebrow="FAQ" title="Questions, answered" />
        </Reveal>
        <Reveal delay={0.06}>
          <div className="mt-12">
            <Accordion items={items} />
          </div>
        </Reveal>
      </Container>
    </section>
  );
}
