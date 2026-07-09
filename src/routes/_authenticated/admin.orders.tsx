import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { adminListOrders, adminUpdateOrder } from "@/lib/admin.functions";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { formatUsd } from "@/lib/pricing";
import { toast } from "sonner";
import { useState } from "react";
import { Input } from "@/components/ui/input";

export const Route = createFileRoute("/_authenticated/admin/orders")({
  component: AdminOrders,
});

const STATUSES = ["ordered","in_progress","waiting_for_client","completed","revision_requested","revision_in_progress","cancelled","archived"] as const;

function AdminOrders() {
  const list = useServerFn(adminListOrders);
  const upd = useServerFn(adminUpdateOrder);
  const qc = useQueryClient();
  const [q, setQ] = useState("");
  const { data } = useQuery({ queryKey: ["admin-orders"], queryFn: () => list() });
  const filtered = (data ?? []).filter((o: any) => !q || o.order_code.toLowerCase().includes(q.toLowerCase()) || o.service_name.toLowerCase().includes(q.toLowerCase()));

  async function setStatus(id: string, status: string) {
    try { await upd({ data: { orderId: id, status: status as any } }); toast.success("Updated"); qc.invalidateQueries({ queryKey: ["admin-orders"] }); }
    catch (e: any) { toast.error(e?.message ?? "Failed"); }
  }

  return (
    <div className="space-y-4">
      <Input placeholder="Search orders…" value={q} onChange={(e) => setQ(e.target.value)} className="max-w-sm" />
      <Card className="divide-y divide-border">
        {filtered.map((o: any) => (
          <div key={o.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
            <div>
              <Link to="/admin/orders/$id" params={{ id: o.id }} className="font-medium hover:underline">{o.service_name}</Link>
              <p className="text-xs text-muted-foreground font-mono">{o.order_code} · {new Date(o.created_at).toLocaleDateString()}</p>
            </div>
            <div className="flex items-center gap-3">
              <span className="text-sm font-medium">{formatUsd(Number(o.price))}</span>
              <select
                value={o.status}
                onChange={(e) => setStatus(o.id, e.target.value)}
                className="rounded-md border border-border bg-background px-2 py-1 text-sm">
                {STATUSES.map(s => <option key={s} value={s}>{s.replaceAll("_", " ")}</option>)}
              </select>
              <Link to="/admin/orders/$id" params={{ id: o.id }}><Button variant="outline" size="sm">Open</Button></Link>
            </div>
          </div>
        ))}
        {filtered.length === 0 && <p className="p-10 text-center text-sm text-muted-foreground">No orders.</p>}
      </Card>
    </div>
  );
}
