import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ArrowRight, Calendar, Clock } from "lucide-react";
import { Container } from "@/components/ui/Container";
import { Badge } from "@/components/ui/Badge";
import { Prose } from "@/components/ui/Prose";
import { PostCover } from "@/components/blog/PostCover";
import { CTASection } from "@/components/sections/CTASection";
import { posts, getPost, formatDate, sortedPosts, tagMeta } from "@/content/blog";
import { buildMetadata } from "@/lib/metadata";

const headerGradients: Record<string, string> = {
  primary: "from-primary-600/35 via-primary-700/10",
  cyan: "from-ccyan/30 via-info/10",
  purple: "from-cpurple/30 via-primary-700/10",
  info: "from-info/30 via-primary-700/10",
};

export function generateStaticParams() {
  return posts.map((p) => ({ slug: p.slug }));
}

export function generateMetadata({ params }: { params: { slug: string } }): Metadata {
  const post = getPost(params.slug);
  if (!post) return buildMetadata({ title: "Blog", path: "/blog" });
  return buildMetadata({
    title: post.title,
    description: post.description,
    path: `/blog/${post.slug}`,
  });
}

export default function BlogPostPage({ params }: { params: { slug: string } }) {
  const post = getPost(params.slug);
  if (!post) notFound();

  const tone = tagMeta[post.tag]?.tone ?? "primary";
  const initials = post.author
    .split(" ")
    .map((p) => p[0])
    .slice(0, 2)
    .join("");
  const related = sortedPosts.filter((p) => p.slug !== post.slug).slice(0, 2);

  return (
    <>
      <article>
        {/* Cover header */}
        <header className="relative overflow-hidden border-b border-dark-700/60">
          <div
            className={`absolute inset-0 bg-gradient-to-br ${headerGradients[tone]} to-transparent`}
            aria-hidden
          />
          <div className="grid-bg absolute inset-0 opacity-20" aria-hidden />
          <div className="glow-primary pointer-events-none absolute inset-x-0 top-0 h-72" aria-hidden />
          <span
            aria-hidden
            className="pointer-events-none absolute -bottom-16 right-0 select-none text-[16rem] font-bold leading-none text-white/[0.04]"
          >
            {post.title.charAt(0).toUpperCase()}
          </span>

          <Container size="narrow" className="relative pb-14 pt-32 sm:pt-40">
            <Link
              href="/blog"
              className="inline-flex items-center gap-1.5 text-sm text-dark-300 transition-colors hover:text-dark-100"
            >
              <ArrowLeft className="h-4 w-4" /> All articles
            </Link>

            <div className="mt-8">
              <Badge tone={tone as "primary" | "cyan" | "purple" | "info"}>{post.tag}</Badge>
              <h1 className="mt-5 text-balance text-3xl font-semibold leading-tight tracking-tight text-dark-50 sm:text-[2.6rem]">
                {post.title}
              </h1>
              <p className="mt-4 text-pretty text-lg leading-relaxed text-dark-300">
                {post.description}
              </p>

              <div className="mt-7 flex items-center gap-3">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-gradient-to-br from-primary-500/30 to-primary-700/30 text-xs font-semibold text-primary-200">
                  {initials}
                </span>
                <div className="flex flex-col">
                  <span className="text-sm font-medium text-dark-100">{post.author}</span>
                  <span className="flex items-center gap-3 text-xs text-dark-500">
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="h-3 w-3" />
                      {formatDate(post.date)}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Clock className="h-3 w-3" />
                      {post.readingTime}
                    </span>
                  </span>
                </div>
              </div>
            </div>
          </Container>
        </header>

        {/* Body */}
        <Container size="narrow" className="py-14">
          <Prose body={post.body} />

          <div className="mt-12 border-t border-dark-700/60 pt-8">
            <Link
              href="/blog"
              className="inline-flex items-center gap-1.5 text-sm text-dark-400 transition-colors hover:text-dark-100"
            >
              <ArrowLeft className="h-4 w-4" /> Back to all articles
            </Link>
          </div>
        </Container>
      </article>

      {/* More articles */}
      {related.length > 0 ? (
        <section className="border-t border-dark-700/60 py-16">
          <Container>
            <h2 className="text-xl font-semibold tracking-tight text-dark-50">More articles</h2>
            <div className="mt-8 grid gap-6 md:grid-cols-2">
              {related.map((p) => (
                <Link
                  key={p.slug}
                  href={`/blog/${p.slug}`}
                  className="group flex h-full flex-col overflow-hidden rounded-2xl border border-dark-700/60 bg-dark-800/40 transition-all duration-200 hover:-translate-y-1 hover:border-dark-600/70 hover:bg-dark-800"
                >
                  <PostCover title={p.title} tag={p.tag} className="aspect-[16/9]" />
                  <div className="flex flex-1 flex-col p-6">
                    <h3 className="text-lg font-semibold tracking-tight text-dark-50">{p.title}</h3>
                    <p className="mt-2 flex-1 text-sm leading-relaxed text-dark-400">
                      {p.description}
                    </p>
                    <span className="mt-5 inline-flex items-center gap-1.5 text-sm font-medium text-primary-300">
                      Read article
                      <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                    </span>
                  </div>
                </Link>
              ))}
            </div>
          </Container>
        </section>
      ) : null}

      <CTASection title="Try OpsPilot AI" />
    </>
  );
}
