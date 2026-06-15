import type { Metadata } from "next";
import { Container } from "@/components/ui/Container";
import { PageHeader } from "@/components/sections/PageHeader";
import { BlogList } from "@/components/blog/BlogList";
import { sortedPosts, allTags } from "@/content/blog";
import { buildMetadata } from "@/lib/metadata";

export const metadata: Metadata = buildMetadata({
  title: "Blog",
  description:
    "Notes from the OpsPilot AI team on AI-assisted operations, safe automation, and running a local LLM for private DevOps.",
  path: "/blog",
});

export default function BlogPage() {
  return (
    <>
      <PageHeader
        eyebrow="Blog"
        title="Notes on AI-assisted operations"
        description="Product updates and engineering write-ups on building an AI copilot that's safe to point at production."
      />

      <section className="pb-24">
        <Container>
          <BlogList posts={sortedPosts} tags={allTags} />
        </Container>
      </section>
    </>
  );
}
