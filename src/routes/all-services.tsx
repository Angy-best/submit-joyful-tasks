import { createFileRoute } from "@tanstack/react-router";
import { PublicNav } from "@/components/PublicNav";
import { PublicFooter } from "@/components/PublicFooter";

export const Route = createFileRoute("/all-services")({
  head: () => ({
    meta: [
      { title: "Services · Submit Tasks" },
      { name: "description", content: "Browse the writing, design, translation, research, audio and video services you can order on Submit Tasks." },
      { property: "og:title", content: "Services · Submit Tasks" },
      { property: "og:description", content: "The full list of professional services you can order on Submit Tasks, with clear pricing and delivery times." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: ServicesPublicPage,
});

function ServicesPublicPage() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <PublicNav />
      <main className="mx-auto max-w-6xl px-6 py-24">
        <h1 className="font-display text-5xl tracking-tight">Services</h1>
        <p className="mt-4 text-muted-foreground">This page is coming soon.</p>
      </main>
      <PublicFooter />
    </div>
  );
}
