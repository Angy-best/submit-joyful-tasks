import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Search } from "lucide-react";
import { PRICING_LABEL, formatUsd, UPLOADED_PAGES_SLUGS, type PricingModel } from "@/lib/pricing";

type ServiceRow = {
  id: string;
  name: string;
  category: string;
  slug: string;
  pricing_model: PricingModel;
  unit_price: number;
  description: string | null;
};


// Per-slug label overrides for flat-fee services that the pricing sheet expresses in different units.
const PER_PROJECT_LABEL_OVERRIDES: Record<string, string> = {
  "infographic-creation": "per design",
  "social-graphic-design": "per design",
  "social-caption-hashtags": "per caption",
};

function priceLabel(s: ServiceRow) {
  if (s.pricing_model === "per_project") {
    const override = PER_PROJECT_LABEL_OVERRIDES[s.slug];
    return `${formatUsd(Number(s.unit_price))} ${override ?? "flat fee"}`;
  }
  const unit = UPLOADED_PAGES_SLUGS.has(s.slug) && s.pricing_model === "per_page"
    ? "per uploaded page"
    : PRICING_LABEL[s.pricing_model];
  return `${formatUsd(Number(s.unit_price))} ${unit}`;
}

export function PricingTableDialog({ trigger }: { trigger: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");

  const { data, isLoading } = useQuery({
    queryKey: ["pricing-table"],
    enabled: open,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("services")
        .select("id,name,category,slug,pricing_model,unit_price,description")
        .eq("active", true)
        .order("category")
        .order("name");
      if (error) throw error;
      return data as ServiceRow[];
    },
  });

  const grouped = useMemo(() => {
    const g: Record<string, ServiceRow[]> = {};
    const q = search.trim().toLowerCase();
    for (const s of data ?? []) {
      if (q && ![s.name, s.category, s.description].some((value) => String(value ?? "").toLowerCase().includes(q))) continue;
      (g[s.category] ||= []).push(s);
    }
    return Object.entries(g).sort(([a], [b]) => a.localeCompare(b));
  }, [data, search]);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="max-w-3xl max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="font-display text-2xl">Pricing</DialogTitle>
        </DialogHeader>
        <div className="relative min-w-0">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search by task, category, or description…" className="pl-9" aria-label="Search pricing" />
        </div>
        {isLoading && <p className="text-sm text-muted-foreground">Loading pricing…</p>}
        {!isLoading && grouped.length === 0 && (
          <p className="text-sm text-muted-foreground">{search ? "No services match your search." : "No active services."}</p>
        )}
        <div className="space-y-6">
          {grouped.map(([category, rows]) => (
            <div key={category}>
              <h3 className="font-display text-lg mb-2">{category}</h3>
              <div className="rounded-lg border border-border overflow-hidden">
                <table className="w-full text-sm">
                  <thead className="bg-secondary/60 text-left">
                    <tr>
                      <th className="px-3 py-2 font-medium">Service</th>
                      <th className="px-3 py-2 font-medium text-right">Price</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((s) => (
                      <tr key={s.id} className="border-t border-border">
                        <td className="px-3 py-2">{s.name}</td>
                        <td className="px-3 py-2 text-right whitespace-nowrap">{priceLabel(s)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ))}
        </div>
        <div className="pt-2 flex justify-end">
          <Button variant="outline" onClick={() => setOpen(false)}>Close</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
