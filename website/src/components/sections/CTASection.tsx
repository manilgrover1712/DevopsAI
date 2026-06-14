import { ArrowRight } from "lucide-react";
import { Container } from "@/components/ui/Container";
import { Button } from "@/components/ui/Button";
import { Reveal } from "@/components/ui/Reveal";
import { GridBackground } from "@/components/ui/Backgrounds";
import { siteConfig } from "@/content/site";

export function CTASection({
  title = "Put an AI copilot on your infrastructure",
  description = "Join the invite-only beta and start operating Kubernetes and AWS by conversation — safely, and with a full audit trail.",
}: {
  title?: string;
  description?: string;
}) {
  return (
    <section className="py-20 sm:py-28">
      <Container>
        <Reveal>
          <div className="relative overflow-hidden rounded-3xl border border-dark-700/60 bg-gradient-to-b from-dark-800/80 to-dark-900/80 px-6 py-16 text-center shadow-xl shadow-black/30 sm:px-12">
            <div className="glow-primary pointer-events-none absolute inset-x-0 top-0 h-72" aria-hidden />
            <GridBackground />
            <div className="relative mx-auto flex max-w-2xl flex-col items-center">
              <h2 className="text-balance text-3xl font-semibold tracking-tight text-dark-50 sm:text-4xl">
                {title}
              </h2>
              <p className="mt-4 text-pretty text-base leading-relaxed text-dark-400 sm:text-lg">
                {description}
              </p>
              <div className="mt-9 flex flex-col gap-3 sm:flex-row">
                <Button href="/request-access" size="lg">
                  Request access
                  <ArrowRight className="h-4 w-4" />
                </Button>
                <Button href={siteConfig.appUrl} size="lg" variant="secondary">
                  Sign in
                </Button>
              </div>
            </div>
          </div>
        </Reveal>
      </Container>
    </section>
  );
}
