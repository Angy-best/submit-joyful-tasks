import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { adminUpsertService } from "@/lib/admin.functions";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatUsd, PRICING_LABEL, type PricingModel } from "@/lib/pricing";
import { toast } from "sonner";
import { useState } from "react";

export const Route = createFileRoute("/_authenticated/admin/services")({
  component: AdminServices,
});
const MODELS: PricingModel[] = ["per_word","per_minute","per_slide","per_page","per_email","per_design","per_project"];

function AdminServices() {
  const upsert = useServerFn(adminUpsertService);
  const qc = useQueryClient();
  const { data } = useQuery({
    queryKey: ["admin-services"],
    queryFn: async () => {
      const { data } = await supabase.from("services").select("*").order("sort_order");
      return data ?? [];
    },
  });
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<any>({});

  function startEdit(s: any) { setEditingId(s.id); setForm({ ...s }); }

  async function save() {
    try {
      await upsert({ data: {
        id: form.id, category: form.category, name: form.name, slug: form.slug,
        pricing_model: form.pricing_model, unit_price: Number(form.unit_price),
        delivery_days: Number(form.delivery_days), active: !!form.active, description: form.description ?? "",
      }});
      toast.success("Saved");
      setEditingId(null);
      qc.invalidateQueries();
    } catch (e: any) { toast.error(e?.message ?? "Failed"); }
  }

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">Update price, delivery time, and availability for any service. Changes apply to new orders only.</p>
      <Card className="divide-y divide-border">
        {(data ?? []).map((s: any) => (
          <div key={s.id} className="p-4 space-y-2">
            {editingId === s.id ? (
              <div className="grid gap-2 md:grid-cols-6">
                <div className="md:col-span-2"><Label>Name</Label><Input value={form.name} onChange={(e) => setForm({...form, name: e.target.value})} /></div>
                <div><Label>Category</Label><Input value={form.category} onChange={(e) => setForm({...form, category: e.target.value})} /></div>
                <div><Label>Model</Label>
                  <select value={form.pricing_model} onChange={(e) => setForm({...form, pricing_model: e.target.value})}
                    className="w-full rounded-md border border-border bg-background px-2 py-2 text-sm h-9">
                    {MODELS.map(m => <option key={m} value={m}>{m}</option>)}
                  </select>
                </div>
                <div><Label>Price</Label><Input type="number" step="0.01" value={form.unit_price} onChange={(e) => setForm({...form, unit_price: e.target.value})} /></div>
                <div><Label>Days</Label><Input type="number" value={form.delivery_days} onChange={(e) => setForm({...form, delivery_days: e.target.value})} /></div>
                <div className="md:col-span-4"><Label>Description</Label><Input value={form.description ?? ""} onChange={(e) => setForm({...form, description: e.target.value})} /></div>
                <label className="flex items-end gap-2 text-sm"><input type="checkbox" checked={!!form.active} onChange={(e) => setForm({...form, active: e.target.checked})} /> Active</label>
                <div className="flex items-end gap-2">
                  <Button size="sm" onClick={save}>Save</Button>
                  <Button size="sm" variant="outline" onClick={() => setEditingId(null)}>Cancel</Button>
                </div>
              </div>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="font-medium">{s.name} <span className="text-xs text-muted-foreground">· {s.category}</span></p>
                  <p className="text-xs text-muted-foreground">{formatUsd(Number(s.unit_price))} {PRICING_LABEL[s.pricing_model as PricingModel]} · {s.delivery_days}d · {s.active ? "Active" : "Disabled"}</p>
                </div>
                <Button size="sm" variant="outline" onClick={() => startEdit(s)}>Edit</Button>
              </div>
            )}
          </div>
        ))}
      </Card>
    </div>
  );
}
