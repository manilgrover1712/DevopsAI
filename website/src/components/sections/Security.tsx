import { Container } from "@/components/ui/Container";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { Reveal } from "@/components/ui/Reveal";
import { Lock, KeyRound, ScrollText, UserCheck, ServerCog, EyeOff } from "lucide-react";

const items = [
  {
    icon: UserCheck,
    title: "Role-based access",
    body: "Admin and viewer roles, with admin-only management surfaces. Invite-only — no public sign-up.",
  },
  {
    icon: KeyRound,
    title: "Encrypted secrets",
    body: "Cloud credentials are encrypted at rest with Fernet. Without a key, OpsPilot refuses to store them.",
  },
  {
    icon: ScrollText,
    title: "Full audit trail",
    body: "Every write action — from console or chat — is logged and attributed to the user who approved it.",
  },
  {
    icon: EyeOff,
    title: "Private by default",
    body: "Run the LLM locally with Ollama so prompts and infra context never leave your network.",
  },
  {
    icon: ServerCog,
    title: "Self-hostable",
    body: "Deploy on your own infrastructure with Docker Compose or Kubernetes. Air-gapped on Enterprise.",
  },
  {
    icon: Lock,
    title: "Gated write actions",
    body: "Flip a single switch to make any environment read-only. Confirm-before-execute on everything else.",
  },
];

export function Security() {
  return (
    <section id="security" className="scroll-mt-24 border-y border-dark-700/60 bg-dark-900/40 py-20 sm:py-24">
      <Container>
        <Reveal>
          <SectionHeading
            eyebrow="Security & governance"
            title="Built for teams that can’t cut corners"
            description="Security isn't a tier — it's the default. OpsPilot is designed to be trusted with production from day one."
          />
        </Reveal>

        <div className="mt-14 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((item, i) => (
            <Reveal key={item.title} delay={(i % 3) * 0.06}>
              <div className="flex h-full gap-4 rounded-2xl border border-dark-700/60 bg-dark-800/50 p-6">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-danger/12 text-danger ring-1 ring-inset ring-danger/20">
                  <item.icon className="h-5 w-5" />
                </span>
                <div>
                  <h3 className="text-[15px] font-semibold text-dark-50">{item.title}</h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-dark-400">{item.body}</p>
                </div>
              </div>
            </Reveal>
          ))}
        </div>
      </Container>
    </section>
  );
}
