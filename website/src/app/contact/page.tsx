import type { Metadata } from "next";
import { Mail, Github, MessageSquare } from "lucide-react";
import { Container } from "@/components/ui/Container";
import { Reveal } from "@/components/ui/Reveal";
import { PageHeader } from "@/components/sections/PageHeader";
import { ContactForm } from "@/components/forms/ContactForm";
import { siteConfig } from "@/content/site";
import { buildMetadata } from "@/lib/metadata";

export const metadata: Metadata = buildMetadata({
  title: "Contact",
  description: "Get in touch with the OpsPilot AI team. Questions, demos, partnerships, or support.",
  path: "/contact",
});

export default function ContactPage() {
  return (
    <>
      <PageHeader
        eyebrow="Contact"
        title="Talk to us"
        description="Questions about OpsPilot, want a walkthrough, or exploring an Enterprise deployment? We'd love to hear from you."
      />

      <section className="pb-24">
        <Container>
          <div className="grid gap-12 lg:grid-cols-[0.8fr_1.2fr] lg:gap-16">
            <Reveal>
              <div className="flex flex-col gap-5">
                <ContactChannel
                  icon={Mail}
                  title="Email"
                  value={siteConfig.contactEmail}
                  href={`mailto:${siteConfig.contactEmail}`}
                />
                <ContactChannel
                  icon={MessageSquare}
                  title="Request access"
                  value="Join the invite-only beta"
                  href="/request-access"
                />
                <ContactChannel
                  icon={Github}
                  title="GitHub"
                  value="Follow development"
                  href={siteConfig.social.github}
                />
                <p className="mt-2 text-sm leading-relaxed text-dark-500">
                  Product access is invite-only. If you&apos;re looking to try OpsPilot, the fastest
                  path is to request access.
                </p>
              </div>
            </Reveal>

            <Reveal delay={0.1}>
              <div className="rounded-2xl border border-dark-700/60 bg-dark-800/60 p-7 shadow-xl shadow-black/30 backdrop-blur-sm sm:p-9">
                <ContactForm />
              </div>
            </Reveal>
          </div>
        </Container>
      </section>
    </>
  );
}

function ContactChannel({
  icon: Icon,
  title,
  value,
  href,
}: {
  icon: React.ElementType;
  title: string;
  value: string;
  href: string;
}) {
  const external = href.startsWith("http") || href.startsWith("mailto:");
  return (
    <a
      href={href}
      {...(href.startsWith("http") ? { target: "_blank", rel: "noreferrer noopener" } : {})}
      className="flex items-center gap-4 rounded-2xl border border-dark-700/60 bg-dark-800/40 p-5 transition-colors hover:border-dark-600/70 hover:bg-dark-800"
    >
      <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-primary-500/15 text-primary-300 ring-1 ring-inset ring-primary-500/20">
        <Icon className="h-5 w-5" />
      </span>
      <span>
        <span className="block text-sm font-semibold text-dark-100">{title}</span>
        <span className="block text-sm text-dark-400">{value}</span>
      </span>
    </a>
  );
}
