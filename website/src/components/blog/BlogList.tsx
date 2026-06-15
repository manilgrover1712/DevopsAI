"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowRight, Calendar, Clock } from "lucide-react";
import { PostCover } from "@/components/blog/PostCover";
import { Reveal } from "@/components/ui/Reveal";
import { formatDate, type Post } from "@/content/blog";
import { cn } from "@/lib/utils";

export function BlogList({ posts, tags }: { posts: Post[]; tags: string[] }) {
  const [active, setActive] = useState<string>("All");
  const filters = ["All", ...tags];
  const filtered = active === "All" ? posts : posts.filter((p) => p.tag === active);
  const [featured, ...rest] = filtered;

  return (
    <div>
      {/* filter bar */}
      <div className="flex flex-wrap items-center justify-center gap-2">
        {filters.map((f) => (
          <button
            key={f}
            type="button"
            onClick={() => setActive(f)}
            className={cn(
              "rounded-full border px-4 py-1.5 text-sm font-medium transition-colors",
              active === f
                ? "border-primary-500/40 bg-primary-500/15 text-primary-200"
                : "border-dark-700/60 bg-dark-800/40 text-dark-400 hover:border-dark-600 hover:text-dark-100",
            )}
          >
            {f}
          </button>
        ))}
      </div>

      {featured ? (
        <Reveal>
          <Link
            href={`/blog/${featured.slug}`}
            className="group mt-10 grid overflow-hidden rounded-3xl border border-dark-700/60 bg-dark-800/40 transition-colors hover:border-dark-600/70 lg:grid-cols-2"
          >
            <PostCover
              title={featured.title}
              tag={featured.tag}
              className="aspect-[16/10] lg:aspect-auto lg:h-full"
            />
            <div className="flex flex-col justify-center p-7 sm:p-9">
              <h2 className="text-balance text-2xl font-semibold tracking-tight text-dark-50 sm:text-3xl">
                {featured.title}
              </h2>
              <p className="mt-3 text-[15px] leading-relaxed text-dark-400">
                {featured.description}
              </p>
              <PostMeta post={featured} className="mt-6" />
              <span className="mt-6 inline-flex items-center gap-1.5 text-sm font-medium text-primary-300">
                Read article
                <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
              </span>
            </div>
          </Link>
        </Reveal>
      ) : null}

      {rest.length > 0 ? (
        <div className="mt-6 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {rest.map((post, i) => (
            <Reveal key={post.slug} delay={(i % 3) * 0.06}>
              <Link
                href={`/blog/${post.slug}`}
                className="group flex h-full flex-col overflow-hidden rounded-2xl border border-dark-700/60 bg-dark-800/40 transition-all duration-200 hover:-translate-y-1 hover:border-dark-600/70 hover:bg-dark-800"
              >
                <PostCover title={post.title} tag={post.tag} className="aspect-[16/9]" />
                <div className="flex flex-1 flex-col p-6">
                  <h3 className="text-lg font-semibold tracking-tight text-dark-50">
                    {post.title}
                  </h3>
                  <p className="mt-2 flex-1 text-sm leading-relaxed text-dark-400">
                    {post.description}
                  </p>
                  <PostMeta post={post} className="mt-5" />
                </div>
              </Link>
            </Reveal>
          ))}
        </div>
      ) : null}

      {filtered.length === 0 ? (
        <p className="mt-16 text-center text-dark-500">No posts in this category yet.</p>
      ) : null}
    </div>
  );
}

function PostMeta({ post, className }: { post: Post; className?: string }) {
  const initials = post.author
    .split(" ")
    .map((p) => p[0])
    .slice(0, 2)
    .join("");

  return (
    <div className={cn("flex items-center gap-3", className)}>
      <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-gradient-to-br from-primary-500/30 to-primary-700/30 text-[11px] font-semibold text-primary-200">
        {initials}
      </span>
      <div className="flex flex-col">
        <span className="text-xs font-medium text-dark-300">{post.author}</span>
        <span className="flex items-center gap-2.5 text-[11px] text-dark-500">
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
  );
}
