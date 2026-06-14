import { Container } from "@/components/ui/Container";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { GridBackground } from "@/components/ui/Backgrounds";

export function PageHeader({
  eyebrow,
  title,
  description,
}: {
  eyebrow?: string;
  title: React.ReactNode;
  description?: React.ReactNode;
}) {
  return (
    <section className="relative overflow-hidden pb-12 pt-32 sm:pt-40">
      <div className="glow-primary pointer-events-none absolute inset-x-0 top-0 h-96" aria-hidden />
      <GridBackground />
      <Container className="relative">
        <SectionHeading
          as="h1"
          align="center"
          eyebrow={eyebrow}
          title={title}
          description={description}
        />
      </Container>
    </section>
  );
}
