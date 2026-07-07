import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { AppShell } from "@/components/AppShell";
import { Card } from "@/components/ui/card";
import { formatUsd, PRICING_LABEL, type PricingModel } from "@/lib/pricing";
import { Clock, ArrowRight } from "lucide-react";
import { useMemo, useState } from "react";
import { Input } from "@/components/ui/input";

export const Route = createFileRoute("/_authenticated/services")({
  head: () => ({ meta: [{ title: "Order Now — Submit Tasks" }] }),
  component: ServicesPage,
});

function ServicesPage() {
  const [q, setQ] = useState("");
  const { data: services } = useQuery({
    queryKey: ["services"],
    queryFn: async () => {
      const { data } = await supabase.from("services").select("*").eq("active", true).order("sort_order");
      return data ?? [];
    },
  });
  const grouped = useMemo(() => {
    const list = (services ?? []).filter(s => !q || s.name.toLowerCase().includes(q.toLowerCase()) || s.category.toLowerCase().includes(q.toLowerCase()));
    const map = new Map<string, typeof list>();
    list.forEach(s => { const arr = map.get(s.category) ?? []; arr.push(s); map.set(s.category, arr); });
    return Array.from(map.entries());
  }, [services, q]);

  return (
    <AppShell>
      <div>
        <h1 className="font-display text-4xl">What do you need done?</h1>
        <p className="mt-2 text-muted-foreground">Pick a service and place your order. Every service has a fixed delivery window.</p>
        <div className="mt-4 max-w-sm">
          <Input placeholder="Search services…" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
      </div>

      <div className="mt-8 space-y-10">
        {grouped.map(([cat, items]) => (
          <section key={cat}>
            <h2 className="font-display text-2xl">{cat}</h2>
            <div className="mt-3 grid gap-3 md:grid-cols-2 lg:grid-cols-3">
              {items.map(s => (
                <Link key={s.id} to="/order/$slug" params={{ slug: s.slug }}>
                  <Card className="h-full p-5 transition-all hover:border-accent hover:shadow-md">
                    <p className="font-medium">{s.name}</p>
                    <p className="mt-1 text-xs text-muted-foreground line-clamp-2">{s.description}</p>
                    <div className="mt-4 flex items-center justify-between text-sm">
                      <span className="font-medium text-accent">{formatUsd(Number(s.unit_price))} <span className="text-muted-foreground text-xs">{PRICING_LABEL[s.pricing_model as PricingModel]}</span></span>
                      <span className="inline-flex items-center gap-1 text-muted-foreground text-xs"><Clock className="h-3 w-3" />{s.delivery_days}d</span>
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
