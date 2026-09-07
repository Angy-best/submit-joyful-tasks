import { createFileRoute } from "@tanstack/react-router";
import { PublicNav } from "@/components/PublicNav";
import { PublicFooter } from "@/components/PublicFooter";

export const Route = createFileRoute("/blog")({
  head: () => ({
    meta: [
      { title: "Blog · Submit Tasks" },
      { name: "description", content: "Guides and articles from Submit Tasks on getting professional work done without hiring, interviewing or negotiating." },
      { property: "og:title", content: "Blog · Submit Tasks" },
      { property: "og:description", content: "Articles from Submit Tasks on outsourcing tasks to vetted professionals quickly and simply." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: BlogPage,
});

function BlogPage() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <PublicNav />
      <main className="mx-auto max-w-6xl px-6 py-24">
        <h1 className="font-display text-5xl tracking-tight">Blog</h1>
        <p className="mt-4 text-muted-foreground">This page is coming soon.</p>
      </main>
      <PublicFooter />
    </div>
  );
}
