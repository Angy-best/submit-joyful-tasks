import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { AppShell } from "@/components/AppShell";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Clock, ArrowRight, Search } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";

export const Route = createFileRoute("/_authenticated/services")({
  head: () => ({
    meta: [
      { title: "Order Now · Browse services · Submit Tasks" },
      { name: "description", content: "Browse every Submit Tasks service: writing, translation, design, research, audio and video work, each with its own price and delivery window." },
      { property: "og:title", content: "Browse services · Submit Tasks" },
      { property: "og:description", content: "Every Submit Tasks service with its price and delivery window, ready to order from your wallet." },
      { name: "robots", content: "noindex" },
    ],
    scripts: [
      {
        type: "application/ld+json",
        children: JSON.stringify({
          "@context": "https://schema.org",
          "@type": "CollectionPage",
          name: "Submit Tasks services",
          description: "Catalogue of writing, translation, design, research, audio and video services offered by Submit Tasks.",
          isPartOf: { "@id": "https://submit-joyful-tasks.lovable.app/#website" },
        }),
      },
    ],
  }),
  component: ServicesPage,
});

const SERVICES_STATE_KEY = "services:list-state";

function ServicesPage() {
  const [search, setSearch] = useState(() => {
    if (typeof window === "undefined") return "";
    try {
      const raw = sessionStorage.getItem(SERVICES_STATE_KEY);
      if (!raw) return "";
      return (JSON.parse(raw)?.search ?? "") as string;
    } catch { return ""; }
  });
  const { data: services } = useQuery({
    queryKey: ["services"],
    queryFn: async () => {
      const { data } = await supabase.from("services").select("*").eq("active", true).order("sort_order");
      return data ?? [];
    },
  });
  const grouped = useMemo(() => {
    const list = services ?? [];
    const seenNames = new Set<string>();
    const deduped = list.filter(s => {
      const k = (s.name ?? "").trim().toLowerCase();
      if (seenNames.has(k)) return false;
      seenNames.add(k);
      return true;
    });
    const q = search.trim().toLowerCase();
    const filtered = q
      ? deduped.filter(s =>
          (s.name ?? "").toLowerCase().includes(q) ||
          (s.category ?? "").toLowerCase().includes(q) ||
          (s.description ?? "").toLowerCase().includes(q)
        )
      : deduped;
    const map = new Map<string, typeof list>();
    filtered.forEach(s => { const arr = map.get(s.category) ?? []; arr.push(s); map.set(s.category, arr); });
    // Categories always render alphabetically, tasks keep their own order.
    return Array.from(map.entries()).sort((a, b) =>
      String(a[0]).localeCompare(String(b[0]), undefined, { sensitivity: "base" }),
    );
  }, [services, search]);

  // Persist the last search + scroll position so pressing Back from a task
  // returns the user to exactly where they were in the list.
  const restoredRef = useRef(false);
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (restoredRef.current) return;
    if (!services || services.length === 0) return;
    restoredRef.current = true;
    try {
      const raw = sessionStorage.getItem(SERVICES_STATE_KEY);
      const scrollY = raw ? JSON.parse(raw)?.scrollY : null;
      if (typeof scrollY === "number" && scrollY > 0) {
        // The list renders progressively, so retry until the page is tall enough.
        let tries = 0;
        const tick = () => {
          window.scrollTo(0, scrollY);
          if (Math.abs(window.scrollY - scrollY) > 4 && tries++ < 20) requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      }
    } catch { /* ignore */ }
  }, [services]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const save = () => {
      try {
        sessionStorage.setItem(
          SERVICES_STATE_KEY,
          JSON.stringify({ search, scrollY: window.scrollY }),
        );
      } catch { /* ignore */ }
    };
    window.addEventListener("scroll", save, { passive: true });
    window.addEventListener("beforeunload", save);
    window.addEventListener("pagehide", save);
    return () => {
      save();
      window.removeEventListener("scroll", save);
      window.removeEventListener("beforeunload", save);
      window.removeEventListener("pagehide", save);
    };
  }, [search]);



  return (
    <AppShell>
      <div>
        <h1 className="font-display text-4xl">What do you need done?</h1>
        <p className="mt-2 text-muted-foreground">Browse every task by category. Click one to open its order form.</p>
      </div>

      <div className="mt-6 relative max-w-xl">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
        <Input
          value={search}
          onChange={e => setSearch(e.target.value)}
          placeholder="Search by task, category, or description…"
          className="pl-9"
        />
      </div>

      <div className="mt-8 space-y-10">
        {grouped.length === 0 && (
          <p className="text-sm text-muted-foreground">No tasks match your search.</p>
        )}
        {grouped.map(([cat, items]) => (
          <section key={cat}>
            <h2 className="font-display text-2xl">{cat}</h2>
            <div className="mt-3 grid gap-3 md:grid-cols-2 lg:grid-cols-3">
              {items.map(s => (
                <Link key={s.id} to="/order/$slug" params={{ slug: s.slug }}>
                  <Card className="h-full p-5 transition-all hover:border-accent hover:shadow-md">
                    <p className="font-medium">{s.name}</p>
                    <p className="mt-1 text-xs text-muted-foreground line-clamp-2">{s.description}</p>
                    <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-sm">
                      <span className="inline-flex items-center gap-1 text-muted-foreground text-xs"><Clock className="h-3 w-3" />{s.delivery_days} days standard delivery</span>

                    </div>

                    <div className="mt-3 inline-flex items-center gap-1 text-xs text-muted-foreground">Order now <ArrowRight className="h-3 w-3" /></div>
                  </Card>
                </Link>
              ))}
            </div>
          </section>
        ))}
      </div>
    </AppShell>
  );
}
