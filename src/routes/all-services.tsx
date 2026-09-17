import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useMemo, useState } from "react";
import { Search } from "lucide-react";
import { PublicNav } from "@/components/PublicNav";
import { PublicFooter } from "@/components/PublicFooter";
import { Input } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
import { listPublicServices } from "@/lib/public-services.functions";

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
  const listServices = useServerFn(listPublicServices);
  const { data: services } = useQuery({ queryKey: ["public-services"], queryFn: () => listServices() });
  const [search, setSearch] = useState("");
  const grouped = useMemo(() => {
    const q = search.trim().toLowerCase();
    const filtered = (services ?? []).filter((service) => !q || [service.name, service.category, service.description]
      .some((value) => String(value ?? "").toLowerCase().includes(q)));
    const groups = new Map<string, typeof filtered>();
    for (const service of filtered) groups.set(service.category, [...(groups.get(service.category) ?? []), service]);
    return [...groups.entries()].sort(([a], [b]) => a.localeCompare(b));
  }, [services, search]);

  return (
    <div className="min-h-screen bg-background text-foreground">
      <PublicNav />
      <main className="mx-auto max-w-6xl px-6 py-16 sm:py-24">
        <h1 className="font-display text-5xl tracking-tight">Services</h1>
        <p className="mt-4 max-w-2xl text-muted-foreground">Find professional writing, design, translation, research, audio, video, and business support tasks.</p>
        <div className="relative mt-8 max-w-xl">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search by task, category, or description…" className="pl-9" aria-label="Search services" />
        </div>
        <div className="mt-10 space-y-10">
          {grouped.length === 0 && <p className="text-sm text-muted-foreground">No services match your search.</p>}
          {grouped.map(([category, rows]) => (
            <section key={category}>
              <h2 className="font-display text-2xl">{category}</h2>
              <div className="mt-3 grid gap-3 md:grid-cols-2 lg:grid-cols-3">
                {rows.map((service) => (
                  <Card key={service.id} className="p-5">
                    <h3 className="font-display text-lg">{service.name}</h3>
                    {service.description && <p className="mt-2 text-sm text-muted-foreground">{service.description}</p>}
                  </Card>
                ))}
              </div>
            </section>
          ))}
        </div>
      </main>
      <PublicFooter />
    </div>
  );
}
