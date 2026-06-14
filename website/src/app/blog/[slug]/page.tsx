import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { Container } from "@/components/ui/Container";
import { Badge } from "@/components/ui/Badge";
import { Prose } from "@/components/ui/Prose";
import { CTASection } from "@/components/sections/CTASection";
import { posts, getPost, formatDate } from "@/content/blog";
import { buildMetadata } from "@/lib/metadata";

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

  return (
    <>
      <article className="pt-28">
        <Container size="narrow">
          <Link
            href="/blog"
            className="inline-flex items-center gap-1.5 text-sm text-dark-400 transition-colors hover:text-dark-100"
          >
            <ArrowLeft className="h-4 w-4" /> All articles
          </Link>

          <header className="mt-8">
            <Badge tone="primary">{post.tag}</Badge>
            <h1 className="mt-4 text-balance text-3xl font-semibold tracking-tight text-dark-50 sm:text-4xl">
              {post.title}
            </h1>
            <div className="mt-5 flex items-center gap-3 text-sm text-dark-500">
              <span>{post.author}</span>
              <span aria-hidden>·</span>
              <span>{formatDate(post.date)}</span>
              <span aria-hidden>·</span>
              <span>{post.readingTime}</span>
            </div>
          </header>

          <div className="mt-10">
            <Prose body={post.body} />
          </div>
        </Container>
      </article>

      <div className="mt-12">
        <CTASection title="Try OpsPilot AI" />
      </div>
    </>
  );
}
