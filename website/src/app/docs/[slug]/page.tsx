import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { Prose } from "@/components/ui/Prose";
import { docs, getDoc } from "@/content/docs";
import { buildMetadata } from "@/lib/metadata";

export function generateStaticParams() {
  return docs.map((d) => ({ slug: d.slug }));
}

export function generateMetadata({ params }: { params: { slug: string } }): Metadata {
  const doc = getDoc(params.slug);
  if (!doc) return buildMetadata({ title: "Documentation", path: "/docs" });
  return buildMetadata({
    title: doc.title,
    description: doc.description,
    path: `/docs/${doc.slug}`,
  });
}

export default function DocPage({ params }: { params: { slug: string } }) {
  const doc = getDoc(params.slug);
  if (!doc) notFound();

  const index = docs.findIndex((d) => d.slug === doc.slug);
  const prev = index > 0 ? docs[index - 1] : null;
  const next = index < docs.length - 1 ? docs[index + 1] : null;

  return (
    <article>
      <header className="mb-8">
        <p className="text-sm font-medium text-primary-300">{doc.section}</p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight text-dark-50">{doc.title}</h1>
        <p className="mt-3 text-[15px] text-dark-400">{doc.description}</p>
      </header>

      <Prose body={doc.body} />

      <nav className="mt-14 grid gap-4 border-t border-dark-700/60 pt-8 sm:grid-cols-2">
        {prev ? (
          <Link
            href={`/docs/${prev.slug}`}
            className="group flex flex-col rounded-xl border border-dark-700/60 bg-dark-800/40 p-4 transition-colors hover:border-dark-600/70"
          >
            <span className="flex items-center gap-1.5 text-xs text-dark-500">
              <ArrowLeft className="h-3.5 w-3.5" /> Previous
            </span>
            <span className="mt-1 text-sm font-medium text-dark-100">{prev.title}</span>
          </Link>
        ) : (
          <span />
        )}
        {next ? (
          <Link
            href={`/docs/${next.slug}`}
            className="group flex flex-col rounded-xl border border-dark-700/60 bg-dark-800/40 p-4 text-right transition-colors hover:border-dark-600/70 sm:items-end"
          >
            <span className="flex items-center gap-1.5 text-xs text-dark-500">
              Next <ArrowRight className="h-3.5 w-3.5" />
            </span>
            <span className="mt-1 text-sm font-medium text-dark-100">{next.title}</span>
          </Link>
        ) : (
          <span />
        )}
      </nav>
    </article>
  );
}
