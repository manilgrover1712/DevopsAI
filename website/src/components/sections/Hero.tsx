import { Sparkles, ArrowRight, BookOpen } from "lucide-react";
import { Container } from "@/components/ui/Container";
import { Button } from "@/components/ui/Button";
import { GridBackground, GradientOrbs } from "@/components/ui/Backgrounds";
import { AssistantMock } from "./AssistantMock";

export function Hero() {
  return (
    <section className="relative overflow-hidden pb-16 pt-40 sm:pb-24 sm:pt-48">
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
              className="mt-6 text-balance text-4xl font-bold leading-[1.05] tracking-tight text-dark-50 sm:text-5xl lg:text-6xl"
              style={{ animation: "slideUp 0.6s ease-out both" }}
            >
              Your AI copilot for{" "}
              <span className="gradient-shimmer">DevOps.</span>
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

            <div
              className="mt-8 flex items-center gap-3"
              style={{ animation: "slideUp 0.6s ease-out 0.32s both" }}
            >
              <div className="flex -space-x-2.5">
                {["SR", "MK", "AJ", "LP"].map((init) => (
                  <span
                    key={init}
                    className="grid h-8 w-8 place-items-center rounded-full border-2 border-dark-950 bg-gradient-to-br from-primary-500/40 to-primary-700/40 text-[10px] font-bold text-primary-200 ring-1 ring-inset ring-primary-500/20"
                  >
                    {init}
                  </span>
                ))}
              </div>
              <p className="text-sm text-dark-500">
                Joined by{" "}
                <span className="font-medium text-dark-300">100+ engineers</span>{" "}
                in private beta
              </p>
            </div>
          </div>

          {/* visual */}
          <div className="relative" style={{ animation: "slideUp 0.7s ease-out 0.2s both" }}>
            <div className="absolute -inset-4 -z-10 rounded-3xl bg-primary-600/15 blur-3xl" aria-hidden />
            <div className="absolute -inset-[1px] -z-10 rounded-[17px] bg-gradient-to-br from-primary-500/25 via-transparent to-ccyan/10" aria-hidden />
            <AssistantMock />
          </div>
        </div>
      </Container>
    </section>
  );
}
