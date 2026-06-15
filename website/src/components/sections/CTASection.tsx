"use client";

import { ArrowRight, Github } from "lucide-react";
import { Container } from "@/components/ui/Container";
import { Button } from "@/components/ui/Button";
import { Reveal } from "@/components/ui/Reveal";
import { siteConfig } from "@/content/site";

export function CTASection({
  title = "Put an AI copilot on your infrastructure",
  description = "Join the invite-only beta and start operating Kubernetes and AWS by conversation — safely, with a full audit trail, and with your LLM running locally.",
}: {
  title?: string;
  description?: string;
}) {
  return (
    <section className="py-20 sm:py-28">
      <Container>
        <Reveal>
          <div className="relative overflow-hidden rounded-3xl border border-dark-700/50 bg-dark-900 px-6 py-20 text-center shadow-2xl shadow-black/50 sm:px-16">

            {/* Multi-color beam backdrop */}
            <div aria-hidden className="pointer-events-none absolute inset-0">
              {/* Top-center indigo glow */}
              <div className="absolute left-1/2 top-0 h-64 w-[600px] -translate-x-1/2 rounded-full bg-primary-600/30 blur-[80px]" />
              {/* Left cyan tint */}
              <div className="absolute -left-16 top-1/2 h-48 w-64 -translate-y-1/2 rounded-full bg-ccyan/15 blur-[60px]" />
              {/* Right purple tint */}
              <div className="absolute -right-16 top-1/2 h-48 w-64 -translate-y-1/2 rounded-full bg-cpurple/15 blur-[60px]" />
              {/* Faint grid */}
              <div
                className="grid-bg absolute inset-0 opacity-30"
                style={{
                  maskImage: "radial-gradient(60% 50% at 50% 0%, black, transparent)",
                  WebkitMaskImage: "radial-gradient(60% 50% at 50% 0%, black, transparent)",
                }}
              />
              {/* Subtle top border beam */}
              <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-primary-500/60 to-transparent" />
            </div>

            <div className="relative mx-auto flex max-w-2xl flex-col items-center">
              {/* Eyebrow */}
              <span className="eyebrow mb-4">
                <span className="h-1.5 w-1.5 rounded-full bg-success animate-pulse" />
                Invite-only beta · Now open
              </span>

              <h2 className="text-balance text-3xl font-bold tracking-tight text-dark-50 sm:text-4xl lg:text-5xl">
                {title}
              </h2>

              <p className="mt-5 text-pretty text-base leading-relaxed text-dark-400 sm:text-lg">
                {description}
              </p>

              <div className="mt-10 flex flex-col gap-3 sm:flex-row">
                <Button href="/request-access" size="lg">
                  Request early access
                  <ArrowRight className="h-4 w-4" />
                </Button>
                <Button href={siteConfig.social.github} size="lg" variant="secondary">
                  <Github className="h-4 w-4" />
                  View on GitHub
                </Button>
              </div>

              <p className="mt-6 text-xs text-dark-600">
                Self-hostable · No credit card · LLM runs locally
              </p>
            </div>
          </div>
        </Reveal>
      </Container>
    </section>
  );
}
