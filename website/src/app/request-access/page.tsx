import type { Metadata } from "next";
import { ShieldCheck, Clock, Lock } from "lucide-react";
import { Container } from "@/components/ui/Container";
import { Reveal } from "@/components/ui/Reveal";
import { GridBackground, GradientOrbs } from "@/components/ui/Backgrounds";
import { RequestAccessForm } from "@/components/forms/RequestAccessForm";
import { buildMetadata } from "@/lib/metadata";

export const metadata: Metadata = buildMetadata({
  title: "Request access",
  description:
    "Request access to the OpsPilot AI invite-only beta. Tell us about your team and we'll send an invite with onboarding steps.",
  path: "/request-access",
});

const perks = [
  { icon: Clock, title: "Free during beta", body: "Starter is free while we're in beta — no card required." },
  { icon: Lock, title: "Self-hostable", body: "Run it on your own infrastructure with a local LLM." },
  { icon: ShieldCheck, title: "Invite-only", body: "Reviewed access keeps the beta focused and secure." },
];

export default function RequestAccessPage() {
  return (
    <section className="relative overflow-hidden pb-24 pt-32 sm:pt-40">
      <div className="glow-primary pointer-events-none absolute inset-x-0 top-0 h-96" aria-hidden />
      <GridBackground />
      <GradientOrbs />

      <Container className="relative">
        <div className="grid gap-12 lg:grid-cols-[0.85fr_1.15fr] lg:gap-16">
          <Reveal>
            <div>
              <span className="eyebrow">Invite-only beta</span>
              <h1 className="mt-6 text-balance text-4xl font-semibold tracking-tight text-dark-50 sm:text-5xl">
                Request access to OpsPilot AI
              </h1>
              <p className="mt-5 text-pretty text-lg leading-relaxed text-dark-400">
                Tell us a little about your team and what you&apos;d like to operate. We review
                requests in order and send an invite with onboarding steps.
              </p>

              <ul className="mt-10 flex flex-col gap-5">
                {perks.map((p) => (
                  <li key={p.title} className="flex items-start gap-3.5">
                    <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-primary-500/15 text-primary-300 ring-1 ring-inset ring-primary-500/20">
                      <p.icon className="h-5 w-5" />
                    </span>
                    <div>
                      <p className="text-[15px] font-semibold text-dark-100">{p.title}</p>
                      <p className="mt-0.5 text-sm text-dark-400">{p.body}</p>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          </Reveal>

          <Reveal delay={0.1}>
            <div className="rounded-2xl border border-dark-700/60 bg-dark-800/60 p-7 shadow-xl shadow-black/30 backdrop-blur-sm sm:p-9">
              <RequestAccessForm />
            </div>
          </Reveal>
        </div>
      </Container>
    </section>
  );
}
