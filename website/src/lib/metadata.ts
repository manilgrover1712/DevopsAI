import type { Metadata } from "next";
import { siteConfig } from "@/content/site";

type BuildMetaArgs = {
  title?: string;
  description?: string;
  path?: string;
  image?: string;
};

/** DRY helper for per-page metadata with sensible OpenGraph/Twitter defaults. */
export function buildMetadata({
  title,
  description = siteConfig.description,
  path = "/",
  image,
}: BuildMetaArgs = {}): Metadata {
  const url = new URL(path, siteConfig.url).toString();
  const ogImage = image ?? "/opengraph-image";
  const fullTitle = title ? `${title} · ${siteConfig.name}` : `${siteConfig.name} — ${siteConfig.tagline}`;

  return {
    title: title ?? `${siteConfig.name} — ${siteConfig.tagline}`,
    description,
    alternates: { canonical: url },
    openGraph: {
      type: "website",
      url,
      siteName: siteConfig.name,
      title: fullTitle,
      description,
      images: [{ url: ogImage, width: 1200, height: 630, alt: siteConfig.name }],
    },
    twitter: {
      card: "summary_large_image",
      title: fullTitle,
      description,
      images: [ogImage],
    },
  };
}
