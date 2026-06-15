"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu, X, ArrowUpRight } from "lucide-react";
import { Logo } from "@/components/ui/Logo";
import { Button } from "@/components/ui/Button";
import { Container } from "@/components/ui/Container";
import { mainNav } from "@/content/nav";
import { siteConfig } from "@/content/site";
import { cn } from "@/lib/utils";

export function Navbar() {
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);
  const pathname = usePathname();

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  useEffect(() => {
    document.body.style.overflow = open ? "hidden" : "";
    return () => {
      document.body.style.overflow = "";
    };
  }, [open]);

  return (
    <header
      className={cn(
        "fixed inset-x-0 top-0 z-50 transition-all duration-300",
        scrolled
          ? "border-b border-dark-700/60 bg-dark-950/80 backdrop-blur-xl"
          : "border-b border-transparent bg-transparent",
      )}
    >
      {/* Announcement bar */}
      <div className="border-b border-primary-500/15 bg-primary-600/8 py-1.5 text-center text-xs font-medium text-primary-300/80 backdrop-blur-sm">
        <span className="hidden sm:inline">OpsPilot is now in </span>
        <span className="font-semibold text-primary-300">invite-only beta</span>
        <span className="hidden sm:inline text-primary-300/50"> · self-hostable · local LLM via Ollama</span>
      </div>
      <Container>
        <nav className="flex h-16 items-center justify-between gap-4" aria-label="Primary">
          <Logo />

          <div className="hidden items-center gap-1 md:flex">
            {mainNav.map((link) => {
              const active = pathname === link.href || pathname.startsWith(link.href + "/");
              return (
                <Link
                  key={link.href}
                  href={link.href}
                  className={cn(
                    "rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                    active ? "text-white" : "text-dark-300 hover:text-white",
                  )}
                >
                  {link.label}
                </Link>
              );
            })}
          </div>

          <div className="hidden items-center gap-2 md:flex">
            <a
              href={siteConfig.appUrl}
              className="rounded-lg px-3 py-2 text-sm font-medium text-dark-300 transition-colors hover:text-white"
            >
              Sign in
            </a>
            <Button href="/request-access" size="sm">
              Request access
            </Button>
          </div>

          <button
            type="button"
            className="grid h-10 w-10 place-items-center rounded-lg border border-dark-700/60 text-dark-200 md:hidden"
            onClick={() => setOpen((v) => !v)}
            aria-label={open ? "Close menu" : "Open menu"}
            aria-expanded={open}
          >
            {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </nav>
      </Container>

      {/* Mobile drawer */}
      <div
        className={cn(
          "md:hidden",
          open ? "pointer-events-auto" : "pointer-events-none",
        )}
      >
        <div
          className={cn(
            "fixed inset-x-0 top-16 z-40 origin-top border-b border-dark-700/60 bg-dark-950/95 backdrop-blur-xl transition-all duration-200",
            open ? "opacity-100" : "-translate-y-2 opacity-0",
          )}
        >
          <Container className="flex flex-col gap-1 py-4">
            {mainNav.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                className="rounded-lg px-3 py-3 text-base font-medium text-dark-200 hover:bg-dark-800/60 hover:text-white"
              >
                {link.label}
              </Link>
            ))}
            <a
              href={siteConfig.appUrl}
              className="flex items-center justify-between rounded-lg px-3 py-3 text-base font-medium text-dark-200 hover:bg-dark-800/60 hover:text-white"
            >
              Sign in
              <ArrowUpRight className="h-4 w-4" />
            </a>
            <Button href="/request-access" size="lg" className="mt-2 w-full">
              Request access
            </Button>
          </Container>
        </div>
      </div>
    </header>
  );
}
