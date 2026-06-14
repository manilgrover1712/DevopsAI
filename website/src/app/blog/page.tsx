import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Container } from "@/components/ui/Container";
import { Reveal } from "@/components/ui/Reveal";
import { Badge } from "@/components/ui/Badge";
import { PageHeader } from "@/components/sections/PageHeader";
import { sortedPosts, formatDate } from "@/content/blog";
import { buildMetadata } from "@/lib/metadata";

export const metadata: Metadata = buildMetadata({
  title: "Blog",
  description:
    "Notes from the OpsPilot AI team on AI-assisted operations, safe automation, and running a local LLM for private DevOps.",
  path: "/blog",
});

export default function BlogPage() {
  const [featured, ...rest] = sortedPosts;

  return (
    <>
      <PageHeader
        eyebrow="Blog"
        title="Notes on AI-assisted operations"
        description="Product updates and engineering write-ups on building an AI copilot that's safe to point at production."
      />

      <section className="pb-24">
        <Container>
          {featured ? (
            <Reveal>
              <Link
                href={`/blog/${featured.slug}`}
                className="group block overflow-hidden rounded-3xl border border-dark-700/60 bg-dark-800/50 transition-colors hover:border-dark-600/70"
              >
                <div className="grid gap-6 p-7 sm:p-9 lg:grid-cols-2 lg:items-center">
                  <div>
                    <Badge tone="primary">{featured.tag}</Badge>
                    <h2 className="mt-4 text-2xl font-semibold tracking-tight text-dark-50 sm:text-3xl">
                      {featured.title}
                    </h2>
                    <p className="mt-3 text-[15px] leading-relaxed text-dark-400">
                      {featured.description}
                    </p>
                    <div className="mt-5 flex items-center gap-3 text-xs text-dark-500">
                      <span>{formatDate(featured.date)}</span>
                      <span aria-hidden>·</span>
                      <span>{featured.readingTime}</span>
                    </div>
                    <span className="mt-6 inline-flex items-center gap-1.5 text-sm font-medium text-primary-300">
                      Read article
                      <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                    </span>
                  </div>
                  <div className="relative hidden aspect-[16/10] overflow-hidden rounded-2xl border border-dark-700/60 bg-dark-950/60 lg:block">
                    <div className="grid-bg absolute inset-0 opacity-40" aria-hidden />
                    <div className="glow-primary absolute inset-x-0 top-0 h-2/3" aria-hidden />
                    <span className="absolute inset-0 grid place-items-center text-5xl font-semibold tracking-tight text-dark-700">
                      OpsPilot
                    </span>
                  </div>
                </div>
              </Link>
            </Reveal>
          ) : null}

          <div className="mt-8 grid gap-5 md:grid-cols-2">
            {rest.map((post, i) => (
              <Reveal key={post.slug} delay={i * 0.06}>
                <Link
                  href={`/blog/${post.slug}`}
                  className="group flex h-full flex-col rounded-2xl border border-dark-700/60 bg-dark-800/40 p-6 transition-colors hover:border-dark-600/70 hover:bg-dark-800"
                >
                  <Badge tone="gray">{post.tag}</Badge>
                  <h3 className="mt-4 text-lg font-semibold tracking-tight text-dark-50">
                    {post.title}
                  </h3>
                  <p className="mt-2 flex-1 text-sm leading-relaxed text-dark-400">
                    {post.description}
                  </p>
                  <div className="mt-5 flex items-center gap-3 text-xs text-dark-500">
                    <span>{formatDate(post.date)}</span>
                    <span aria-hidden>·</span>
                    <span>{post.readingTime}</span>
                  </div>
                </Link>
              </Reveal>
            ))}
          </div>
        </Container>
      </section>
    </>
  );
}
