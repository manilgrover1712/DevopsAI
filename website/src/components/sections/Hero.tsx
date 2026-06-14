import { Sparkles, ArrowRight, BookOpen } from "lucide-react";
import { Container } from "@/components/ui/Container";
import { Button } from "@/components/ui/Button";
import { GridBackground, GradientOrbs } from "@/components/ui/Backgrounds";
import { AssistantMock } from "./AssistantMock";

export function Hero() {
  return (
    <section className="relative overflow-hidden pb-16 pt-32 sm:pb-24 sm:pt-40">
      <div className="glow-primary pointer-events-none absolute inset-x-0 top-0 h-[42rem]" aria-hidden />
      <GridBackground />
      <GradientOrbs />

      <Container className="relative">
        <div className="grid items-center gap-12 lg:grid-cols-[1.05fr_0.95fr] lg:gap-10">
          {/* copy */}
          <div className="flex flex-col items-start">
            <span className="eyebrow animate-fadeIn">
              <Sparkles className="h-3.5 w-3.5" />
              AI-Powered DevOps Platform
            </span>

            <h1
              className="mt-6 text-balance text-4xl font-semibold leading-[1.05] tracking-tight text-dark-50 sm:text-5xl lg:text-6xl"
              style={{ animation: "slideUp 0.6s ease-out both" }}
            >
              Your AI copilot for{" "}
              <span className="bg-gradient-to-r from-primary-300 via-primary-400 to-primary-500 bg-clip-text text-transparent">
                DevOps.
              </span>
            </h1>

            <p
              className="mt-6 max-w-xl text-pretty text-lg leading-relaxed text-dark-400"
              style={{ animation: "slideUp 0.6s ease-out 0.08s both" }}
            >
              Chat with your Kubernetes clusters and AWS account, diagnose incidents, and take
              real, audited action — all from natural language. Fast like a teammate, safe like a
              change-control process.
            </p>

            <div
              className="mt-9 flex flex-col gap-3 sm:flex-row sm:items-center"
              style={{ animation: "slideUp 0.6s ease-out 0.16s both" }}
            >
              <Button href="/request-access" size="lg">
                Request access
                <ArrowRight className="h-4 w-4" />
              </Button>
              <Button href="/docs" size="lg" variant="secondary">
                <BookOpen className="h-4 w-4" />
                Read the docs
              </Button>
            </div>

            <p
              className="mt-6 text-sm text-dark-500"
              style={{ animation: "slideUp 0.6s ease-out 0.24s both" }}
            >
              Invite-only beta · Self-hostable · Local LLM via Ollama
            </p>
          </div>

          {/* visual */}
          <div className="relative" style={{ animation: "slideUp 0.7s ease-out 0.2s both" }}>
            <div className="absolute -inset-4 -z-10 rounded-3xl bg-primary-600/10 blur-2xl" aria-hidden />
            <AssistantMock />
          </div>
        </div>
      </Container>
    </section>
  );
}
