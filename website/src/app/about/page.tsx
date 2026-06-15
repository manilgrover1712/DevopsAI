import type { Metadata } from "next";
import { Container } from "@/components/ui/Container";
import { Reveal } from "@/components/ui/Reveal";
import { PageHeader } from "@/components/sections/PageHeader";
import { CTASection } from "@/components/sections/CTASection";
import { buildMetadata } from "@/lib/metadata";
import { Badge } from "@/components/ui/Badge";
import { siteConfig } from "@/content/site";
import {
  Target,
  Users,
  ShieldCheck,
  GitBranch,
  Terminal,
  Building2,
  MessageSquare,
  Zap,
  ArrowRight,
  ListChecks,
  MousePointerClick,
  PlayCircle,
  ScrollText,
  Network,
  Lock,
  Github,
  Linkedin,
  Twitter,
} from "lucide-react";

export const metadata: Metadata = buildMetadata({
  title: "About",
  description:
    "Why OpsPilot AI exists: to make infrastructure operations conversational, safe, and auditable for platform and SRE teams.",
  path: "/about",
});

const values = [
  {
    icon: Target,
    title: "Conversational, not cryptic",
    body: "Operating infrastructure shouldn't require memorizing flags. The right interface is a conversation grounded in your real environment.",
  },
  {
    icon: ShieldCheck,
    title: "Safe by construction",
    body: "AI should accelerate ops, not gamble with production. Propose, confirm, execute, audit — every time, no exceptions.",
  },
  {
    icon: Users,
    title: "Built for teams on call",
    body: "The people who get paged deserve tools that respect their time and their judgment. OpsPilot keeps the human in the loop.",
  },
];

const personas = [
  {
    icon: GitBranch,
    title: "Platform & DevOps engineers",
    body: "Operate Kubernetes day to day without living in six terminal tabs. Scale, restart, and inspect workloads from one conversation.",
    tags: ["Scale", "Restart", "Logs", "Pod shell"],
  },
  {
    icon: Terminal,
    title: "Site Reliability Engineers",
    body: "Triage faster under pressure. Ask why a deployment restarted and get an answer with the logs attached — then act, safely.",
    tags: ["Incidents", "Root-cause", "Log analysis"],
  },
  {
    icon: Building2,
    title: "Engineering leads & founders",
    body: "Make cluster health and cloud spend legible to the whole team, without everyone needing to be a kubectl expert.",
    tags: ["Cost", "Cluster health", "RBAC"],
  },
];

const differentiators = [
  {
    title: "Confirm-before-execute, not a blank check",
    body: "Many AI tools either can only talk or are handed full credentials. OpsPilot proposes the exact change, waits for a human, then executes — and records it.",
  },
  {
    title: "Private by default",
    body: "Inference runs through a local LLM (Ollama), so prompts and infrastructure context can stay entirely inside your network.",
  },
  {
    title: "Grounded in your history",
    body: "Retrieval over your past ops Q&A means answers reflect your real environment instead of generic guesses — and improve as your team uses it.",
  },
  {
    title: "One console for the whole loop",
    body: "Kubernetes, AWS cost, IAM, incidents, logs, and uptime live together — so a single question doesn't require stitching tools.",
  },
];

const problemOptions = [
  {
    icon: MessageSquare,
    title: "Chat-only assistants",
    label: "Too cautious",
    labelChip: "badge-blue",
    chip: "bg-info/12 text-info ring-info/20",
    body: "Answer questions all day, but can't touch a thing. You still run every action by hand — the assistant just watches.",
  },
  {
    icon: Zap,
    title: "Autonomous agents",
    label: "Too risky",
    labelChip: "badge-red",
    chip: "bg-danger/12 text-danger ring-danger/20",
    body: "Hand an AI your production credentials and hope. Fast — right up until it does the wrong thing at scale, with no one in the loop.",
  },
];

const pipeline = [
  {
    icon: ListChecks,
    title: "Propose",
    body: "Your request becomes a concrete, named action — exactly what will change, nothing implied.",
  },
  {
    icon: MousePointerClick,
    title: "Confirm",
    body: "You review the proposal and approve it. A short-lived signed token authorizes that one action.",
  },
  {
    icon: PlayCircle,
    title: "Execute",
    body: "OpsPilot validates the target exists, then runs the change against your cluster.",
  },
  {
    icon: ScrollText,
    title: "Audit",
    body: "Every change is logged and attributed to you. There's always an answer to who did what.",
  },
];

const approachPillars = [
  {
    icon: Lock,
    title: "Private by default",
    body: "Inference runs on a local LLM via Ollama — prompts and context can stay inside your network.",
  },
  {
    icon: Network,
    title: "Grounded in your history",
    body: "Retrieval over your past ops Q&A makes answers reflect your real environment, and sharpen over time.",
  },
];

export default function AboutPage() {
  return (
    <>
      <PageHeader
        eyebrow="About"
        title="Make infrastructure operations conversational, safe, and auditable"
        description="OpsPilot AI started from a simple frustration: too much operational knowledge lives in people's heads, and too many tools force a choice between speed and safety."
      />

      {/* The problem — framed as a tension between two bad options */}
      <section className="py-16 sm:py-20">
        <Container>
          <div className="grid gap-12 lg:grid-cols-[0.9fr_1.1fr] lg:gap-16">
            <Reveal>
              <div className="lg:sticky lg:top-28">
                <span className="eyebrow">The problem</span>
                <h2 className="mt-5 text-balance text-2xl font-semibold tracking-tight text-dark-50 sm:text-3xl">
                  Ops knowledge is trapped — and the first AI tools made it riskier
                </h2>
                <p className="mt-4 text-pretty leading-relaxed text-dark-400">
                  The knowledge to run infrastructure — the exact command, where the spend hides,
                  which service is flaky on Mondays — lives in people&apos;s heads, scattered
                  runbooks, and muscle memory. New teammates take months to absorb it; on-call
                  engineers rebuild it at 3am.
                </p>
                <p className="mt-4 text-pretty leading-relaxed text-dark-400">
                  Then AI arrived with two unsatisfying options — and asked you to pick a side.
                </p>
              </div>
            </Reveal>

            <Reveal delay={0.1}>
              <div className="flex flex-col gap-4">
                {problemOptions.map((opt) => (
                  <div
                    key={opt.title}
                    className="rounded-2xl border border-dark-700/60 bg-dark-800/50 p-6"
                  >
                    <div className="flex items-start gap-4">
                      <span
                        className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl ring-1 ring-inset ${opt.chip}`}
                      >
                        <opt.icon className="h-5 w-5" />
                      </span>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2.5">
                          <h3 className="text-[15px] font-semibold text-dark-50">{opt.title}</h3>
                          <span className={`badge ${opt.labelChip}`}>{opt.label}</span>
                        </div>
                        <p className="mt-2 text-sm leading-relaxed text-dark-400">{opt.body}</p>
                      </div>
                    </div>
                  </div>
                ))}
                <p className="px-1 pt-1 text-sm text-dark-500">
                  Neither is good enough for the systems your business actually runs on.
                </p>
              </div>
            </Reveal>
          </div>
        </Container>
      </section>

      {/* Our approach — the synthesis, shown as the confirm→execute pipeline */}
      <section className="relative overflow-hidden border-y border-dark-700/60 bg-dark-900/40 py-16 sm:py-24">
        <div className="glow-primary pointer-events-none absolute inset-x-0 top-0 h-64" aria-hidden />
        <Container className="relative">
          <Reveal>
            <div className="mx-auto max-w-2xl text-center">
              <span className="eyebrow">Our approach</span>
              <h2 className="mt-5 text-balance text-2xl font-semibold tracking-tight text-dark-50 sm:text-3xl">
                A third path: <span className="text-primary-300">confirm&#8209;before&#8209;execute</span>
              </h2>
              <p className="mt-4 text-pretty leading-relaxed text-dark-400">
                OpsPilot makes operations conversational without giving up control. Read-only
                questions are answered straight from your live environment. Anything that changes
                state runs through one disciplined pipeline.
              </p>
            </div>
          </Reveal>

          <Reveal delay={0.1}>
            <ol className="mt-14 grid gap-4 sm:grid-cols-2 lg:grid-cols-4 lg:gap-0">
              {pipeline.map((step, i) => (
                <li key={step.title} className="relative flex flex-col lg:px-5">
                  {/* connector line (desktop) */}
                  {i < pipeline.length - 1 ? (
                    <span
                      aria-hidden
                      className="absolute right-0 top-6 hidden h-px w-10 translate-x-1/2 bg-gradient-to-r from-primary-500/40 to-transparent lg:block"
                    />
                  ) : null}
                  <div className="flex items-center gap-3">
                    <span className="grid h-12 w-12 place-items-center rounded-xl bg-primary-500/15 text-primary-300 ring-1 ring-inset ring-primary-500/20">
                      <step.icon className="h-5 w-5" />
                    </span>
                    <span className="text-xs font-semibold tabular-nums text-dark-600">
                      0{i + 1}
                    </span>
                  </div>
                  <h3 className="mt-4 text-[15px] font-semibold text-dark-50">{step.title}</h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-dark-400">{step.body}</p>
                </li>
              ))}
            </ol>
          </Reveal>

          <Reveal delay={0.15}>
            <div className="mx-auto mt-14 grid max-w-3xl gap-4 sm:grid-cols-2">
              {approachPillars.map((p) => (
                <div
                  key={p.title}
                  className="flex items-start gap-3.5 rounded-2xl border border-dark-700/60 bg-dark-800/50 p-5"
                >
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-primary-500/15 text-primary-300 ring-1 ring-inset ring-primary-500/20">
                    <p.icon className="h-5 w-5" />
                  </span>
                  <div>
                    <h3 className="text-[15px] font-semibold text-dark-50">{p.title}</h3>
                    <p className="mt-1 text-sm leading-relaxed text-dark-400">{p.body}</p>
                  </div>
                </div>
              ))}
            </div>
          </Reveal>
        </Container>
      </section>

      <section className="py-16 sm:py-20">
        <Container>
          <Reveal>
            <h2 className="text-center text-2xl font-semibold tracking-tight text-dark-50 sm:text-3xl">
              What we believe
            </h2>
            <p className="mx-auto mt-3 max-w-xl text-pretty text-center text-dark-400">
              Three principles that shape every decision in the product.
            </p>
          </Reveal>
          <div className="mt-12 grid gap-5 md:grid-cols-3">
            {values.map((v, i) => (
              <Reveal key={v.title} delay={i * 0.07}>
                <div className="group relative h-full overflow-hidden rounded-2xl border border-dark-700/60 bg-dark-800/50 p-7 transition-all duration-200 hover:-translate-y-1 hover:border-dark-600/70 hover:bg-dark-800">
                  <span
                    aria-hidden
                    className="absolute right-4 top-2 select-none text-7xl font-semibold tabular-nums text-dark-700/70"
                  >
                    {i + 1}
                  </span>
                  <span className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-primary-500/50 to-transparent opacity-0 transition-opacity duration-200 group-hover:opacity-100" />
                  <span className="relative grid h-11 w-11 place-items-center rounded-xl bg-primary-500/15 text-primary-300 ring-1 ring-inset ring-primary-500/20">
                    <v.icon className="h-5 w-5" />
                  </span>
                  <h3 className="relative mt-5 text-lg font-semibold tracking-tight text-dark-50">
                    {v.title}
                  </h3>
                  <p className="relative mt-2 text-sm leading-relaxed text-dark-400">{v.body}</p>
                </div>
              </Reveal>
            ))}
          </div>
        </Container>
      </section>

      <section className="border-y border-dark-700/60 bg-dark-900/40 py-16">
        <Container size="narrow">
          <Reveal>
            <h2 className="text-2xl font-semibold tracking-tight text-dark-50 sm:text-3xl">
              How OpsPilot is different
            </h2>
            <p className="mt-3 text-pretty text-dark-400">
              The market is full of chatbots and autonomous agents. OpsPilot is deliberately neither.
            </p>
          </Reveal>
          <div className="mt-10 grid gap-x-10 gap-y-8 sm:grid-cols-2">
            {differentiators.map((d, i) => (
              <Reveal key={d.title} delay={(i % 2) * 0.06}>
                <div className="border-l-2 border-primary-500/40 pl-5">
                  <h3 className="text-[15px] font-semibold text-dark-100">{d.title}</h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-dark-400">{d.body}</p>
                </div>
              </Reveal>
            ))}
          </div>
        </Container>
      </section>

      <section className="py-16 sm:py-20">
        <Container>
          <Reveal>
            <h2 className="text-center text-2xl font-semibold tracking-tight text-dark-50 sm:text-3xl">
              Who it&apos;s for
            </h2>
            <p className="mx-auto mt-3 max-w-xl text-pretty text-center text-dark-400">
              Built for the people who keep production running.
            </p>
          </Reveal>
          <div className="mt-12 grid gap-5 md:grid-cols-3">
            {personas.map((p, i) => (
              <Reveal key={p.title} delay={i * 0.07}>
                <div className="group flex h-full flex-col rounded-2xl border border-dark-700/60 bg-dark-800/50 p-6 transition-all duration-200 hover:-translate-y-1 hover:border-dark-600/70 hover:bg-dark-800">
                  <div className="flex items-center gap-3.5">
                    <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-gradient-to-br from-primary-500/25 to-primary-700/25 text-primary-200 ring-1 ring-inset ring-primary-500/25">
                      <p.icon className="h-5 w-5" />
                    </span>
                    <h3 className="text-[15px] font-semibold leading-tight tracking-tight text-dark-50">
                      {p.title}
                    </h3>
                  </div>
                  <p className="mt-4 flex-1 text-sm leading-relaxed text-dark-400">{p.body}</p>
                  <div className="mt-5 flex flex-wrap gap-1.5 border-t border-dark-700/60 pt-4">
                    {p.tags.map((tag) => (
                      <span
                        key={tag}
                        className="inline-flex items-center rounded-md border border-dark-700/60 bg-dark-900/60 px-2 py-0.5 text-[11px] font-medium text-dark-400"
                      >
                        {tag}
                      </span>
                    ))}
                  </div>
                </div>
              </Reveal>
            ))}
          </div>
        </Container>
      </section>

      {/* Meet the maker */}
      <section className="border-t border-dark-700/60 py-16 sm:py-24">
        <Container>
          <Reveal>
            <div className="overflow-hidden rounded-3xl border border-dark-700/60 bg-dark-800/50 shadow-xl shadow-black/30">
              <div className="grid gap-10 p-8 sm:p-10 lg:grid-cols-[18rem_1fr] lg:gap-14">
                {/* Profile */}
                <div className="flex flex-col items-center text-center lg:items-start lg:text-left">
                  <span className="grid h-24 w-24 place-items-center rounded-2xl bg-gradient-to-br from-primary-500/30 to-primary-700/30 text-2xl font-semibold text-primary-100 ring-1 ring-inset ring-primary-500/30">
                    MG
                  </span>
                  <h3 className="mt-5 text-xl font-semibold tracking-tight text-dark-50">
                    {siteConfig.author}
                  </h3>
                  <p className="mt-1 text-sm text-primary-300">Founder & Creator, OpsPilot AI</p>
                  <div className="mt-4">
                    <Badge tone="primary">5+ years in DevOps</Badge>
                  </div>
                  <div className="mt-6 flex items-center gap-2">
                    <MakerSocial href={siteConfig.social.github} label="GitHub">
                      <Github className="h-4 w-4" />
                    </MakerSocial>
                    <MakerSocial href={siteConfig.social.linkedin} label="LinkedIn">
                      <Linkedin className="h-4 w-4" />
                    </MakerSocial>
                    <MakerSocial href={siteConfig.social.twitter} label="X / Twitter">
                      <Twitter className="h-4 w-4" />
                    </MakerSocial>
                  </div>
                </div>

                {/* Narrative */}
                <div>
                  <span className="eyebrow">Meet the maker</span>
                  <h2 className="mt-5 text-balance text-2xl font-semibold tracking-tight text-dark-50 sm:text-3xl">
                    Built by someone who&apos;s carried the pager
                  </h2>

                  <div className="prose-docs mt-5">
                    <p>
                      I&apos;m {siteConfig.author}, and I&apos;ve spent the last{" "}
                      <strong>five-plus years in DevOps and platform engineering</strong> — building
                      CI/CD pipelines, operating Kubernetes in production, wrangling AWS bills, and
                      taking my turn on call. Long enough to collect a fair amount of scar tissue, and
                      a lot of opinions about what good tooling should feel like.
                    </p>
                    <p>
                      My philosophy is simple: <strong>the best infrastructure tools disappear into
                      the work.</strong> They don&apos;t make you translate intent into syntax, they
                      don&apos;t bury the one thing that matters under ten dashboards, and they never
                      make a change you didn&apos;t ask for. Speed and safety aren&apos;t a
                      trade-off — with the right design, you get both.
                    </p>
                    <p>
                      OpsPilot comes from an <strong>operator&apos;s mindset, not a demo&apos;s.</strong>{" "}
                      Every decision starts from a real 3am question: <em>would I trust this with
                      production?</em> That&apos;s why it proposes before it executes, keeps a human
                      in the loop, logs everything, and can run entirely inside your own network.
                      I&apos;m building the tool I wish I&apos;d had on call.
                    </p>
                  </div>

                  <blockquote className="mt-7 border-l-2 border-primary-500/50 pl-5 text-pretty text-lg font-medium leading-relaxed text-dark-100">
                    “The goal isn&apos;t to take humans out of operations. It&apos;s to give them an
                    assistant fast enough to keep up and careful enough to trust.”
                  </blockquote>
                </div>
              </div>
            </div>
          </Reveal>
        </Container>
      </section>

      <CTASection />
    </>
  );
}

function MakerSocial({
  href,
  label,
  children,
}: {
  href: string;
  label: string;
  children: React.ReactNode;
}) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer noopener"
      aria-label={label}
      className="grid h-9 w-9 place-items-center rounded-lg border border-dark-700/60 text-dark-400 transition-colors hover:border-dark-600 hover:text-dark-100"
    >
      {children}
    </a>
  );
}
