import { Container } from "@/components/ui/Container";
import { Button } from "@/components/ui/Button";
import { GridBackground, GradientOrbs } from "@/components/ui/Backgrounds";

export default function NotFound() {
  return (
    <section className="relative grid min-h-[70vh] place-items-center overflow-hidden pt-16">
      <div className="glow-primary pointer-events-none absolute inset-x-0 top-0 h-96" aria-hidden />
      <GridBackground />
      <GradientOrbs />
      <Container className="relative text-center">
        <p className="text-7xl font-semibold tracking-tight text-primary-400 sm:text-8xl">404</p>
        <h1 className="mt-4 text-2xl font-semibold tracking-tight text-dark-50 sm:text-3xl">
          This page took an unplanned restart
        </h1>
        <p className="mx-auto mt-3 max-w-md text-pretty text-dark-400">
          The page you&apos;re looking for doesn&apos;t exist or has moved. Let&apos;s get you back
          on track.
        </p>
        <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
          <Button href="/">Back to home</Button>
          <Button href="/docs" variant="secondary">
            Browse the docs
          </Button>
        </div>
      </Container>
    </section>
  );
}
