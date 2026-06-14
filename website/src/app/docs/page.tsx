import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Prose } from "@/components/ui/Prose";
import { docs, getDoc } from "@/content/docs";
import { buildMetadata } from "@/lib/metadata";

export const metadata: Metadata = buildMetadata({
  title: "Documentation",
  description:
    "OpsPilot AI documentation — install, connect Kubernetes and AWS, use the AI assistant, and understand the security model.",
  path: "/docs",
});

export default function DocsIndexPage() {
  const intro = getDoc("getting-started");
  const next = docs.filter((d) => d.slug !== "getting-started");

  return (
    <article>
      <header className="mb-8">
        <p className="text-sm font-medium text-primary-300">Documentation</p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight text-dark-50">
          {intro?.title}
        </h1>
        <p className="mt-3 text-[15px] text-dark-400">{intro?.description}</p>
      </header>

      {intro ? <Prose body={intro.body} /> : null}

      <div className="mt-12 grid gap-4 sm:grid-cols-2">
        {next.map((doc) => (
          <Link
            key={doc.slug}
            href={`/docs/${doc.slug}`}
            className="group flex flex-col rounded-2xl border border-dark-700/60 bg-dark-800/40 p-5 transition-colors hover:border-dark-600/70 hover:bg-dark-800"
          >
            <span className="text-xs font-medium uppercase tracking-wider text-dark-500">
              {doc.section}
            </span>
            <span className="mt-1.5 flex items-center gap-1.5 text-[15px] font-semibold text-dark-100">
              {doc.title}
              <ArrowRight className="h-4 w-4 text-dark-500 transition-transform group-hover:translate-x-0.5 group-hover:text-primary-300" />
            </span>
            <span className="mt-1.5 text-sm text-dark-400">{doc.description}</span>
          </Link>
        ))}
      </div>
    </article>
  );
}
