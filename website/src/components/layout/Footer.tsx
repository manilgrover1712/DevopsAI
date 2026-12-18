import Link from "next/link";
import { Github, Twitter, Linkedin } from "lucide-react";
import { Logo } from "@/components/ui/Logo";
import { Container } from "@/components/ui/Container";
import { footerNav } from "@/content/nav";
import { siteConfig } from "@/content/site";

export function Footer() {
  const year = new Date().getFullYear();
  return (
    <footer className="border-t border-dark-700/60 bg-dark-950/60">
      <Container className="py-14">
        <div className="grid grid-cols-2 gap-10 md:grid-cols-5">
          <div className="col-span-2 flex flex-col gap-4 md:col-span-2">
            <Logo />
            <p className="max-w-xs text-sm leading-relaxed text-dark-400">
              An AI copilot for DevOps. Chat with your clusters and cloud, and take real,
              audited action — with a human always in the loop.
            </p>
            <div className="flex items-center gap-2">
              <SocialLink href={siteConfig.social.github} label="GitHub">
                <Github className="h-4 w-4" />
              </SocialLink>
              <SocialLink href={siteConfig.social.twitter} label="X / Twitter">
                <Twitter className="h-4 w-4" />
              </SocialLink>
              <SocialLink href={siteConfig.social.linkedin} label="LinkedIn">
                <Linkedin className="h-4 w-4" />
              </SocialLink>
            </div>
          </div>

          {footerNav.map((col) => (
            <div key={col.title} className="flex flex-col gap-3">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-dark-500">
                {col.title}
              </h3>
              <ul className="flex flex-col gap-2.5">
                {col.links.map((link) => (
                  <li key={link.href + link.label}>
                    {link.href === "/sign-in" ? (
                      <a
                        href={siteConfig.appUrl}
                        className="text-sm text-dark-400 transition-colors hover:text-dark-100"
                      >
                        {link.label}
                      </a>
                    ) : (
                      <Link
                        href={link.href}
                        className="text-sm text-dark-400 transition-colors hover:text-dark-100"
                      >
                        {link.label}
                      </Link>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        <div className="mt-12 flex flex-col items-center justify-between gap-3 border-t border-dark-700/60 pt-6 text-xs text-dark-500 sm:flex-row">
          <p>
            © {year} {siteConfig.author}. Released under the MIT License.
          </p>
          <p>
            Built by{" "}
            <span className="text-dark-300">{siteConfig.author}</span>
          </p>
        </div>
      </Container>
    </footer>
  );
}

function SocialLink({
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
