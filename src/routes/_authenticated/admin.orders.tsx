import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { adminListOrders } from "@/lib/admin.functions";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { formatUsd, formatLongDate, PRICING_LABEL, type PricingModel } from "@/lib/pricing";
import { useState } from "react";
import { MoreVertical, Download, Receipt } from "lucide-react";
import { generateReceiptPdf } from "@/lib/receipt";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/admin/orders")({
  component: AdminOrders,
});

function AdminOrders() {
  const list = useServerFn(adminListOrders);
  const [q, setQ] = useState("");
  const [receipt, setReceipt] = useState<any | null>(null);
  const { data } = useQuery({ queryKey: ["admin-orders"], queryFn: () => list() });
  const filtered = (data ?? []).filter((o: any) => !q || o.order_code.toLowerCase().includes(q.toLowerCase()) || o.service_name.toLowerCase().includes(q.toLowerCase()));

  async function openReceipt(orderId: string) {
    try {
      const { data: order, error } = await supabase.from("orders").select("*").eq("id", orderId).maybeSingle();
      if (error || !order) throw new Error("Order not found");
      const { data: prof } = await supabase.from("profiles").select("first_name,last_name,email,user_code").eq("id", order.user_id).maybeSingle();
      setReceipt({ order, profile: prof });
    } catch (e: any) { toast.error(e?.message ?? "Failed"); }
  }

  function downloadReceipt() {
    if (!receipt) return;
    const name = receipt.profile ? `${receipt.profile.first_name ?? ""} ${receipt.profile.last_name ?? ""}`.trim() : undefined;
    generateReceiptPdf(receipt.order, name);
  }

  return (
    <div className="space-y-4">
      <Input placeholder="Search orders…" value={q} onChange={(e) => setQ(e.target.value)} className="max-w-sm" />
      <Card className="divide-y divide-border">
        {filtered.map((o: any) => (
          <div key={o.id} className="flex flex-wrap items-start justify-between gap-3 p-4">
            <div className="min-w-0">
              <Link to="/admin/orders/$id" params={{ id: o.id }} className="font-medium hover:underline">{o.service_name}</Link>
              <p className="text-xs text-muted-foreground font-mono">{o.order_code} · {new Date(o.created_at).toLocaleDateString()}</p>
              <StatusTag status={o.status} />
            </div>
            <div className="flex items-center gap-2">
              {o.price != null && <span className="text-sm font-medium">{formatUsd(Number(o.price))}</span>}
              <Link to="/admin/orders/$id" params={{ id: o.id }}><Button variant="outline" size="sm">Open</Button></Link>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="ghost" size="icon" aria-label="More"><MoreVertical className="h-4 w-4" /></Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem onClick={() => openReceipt(o.id)}>
                    <Receipt className="h-4 w-4 mr-2" /> Show receipt
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </div>
        ))}
        {filtered.length === 0 && <p className="p-10 text-center text-sm text-muted-foreground">No orders.</p>}
      </Card>

      <Dialog open={!!receipt} onOpenChange={(o) => !o && setReceipt(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Receipt · {receipt?.order?.order_code}</DialogTitle>
          </DialogHeader>
          {receipt && (
            <div className="space-y-2 text-sm">
              <Row k="Customer" v={receipt.profile ? `${receipt.profile.first_name ?? ""} ${receipt.profile.last_name ?? ""}`.trim() || "—" : "—"} />
              <Row k="Email" v={receipt.profile?.email ?? "—"} />
              <Row k="Service" v={receipt.order.service_name} />
              <Row k="Title" v={receipt.order.title} />
              <Row k="Pricing" v={`${formatUsd(Number(receipt.order.unit_price))} ${PRICING_LABEL[receipt.order.pricing_model as PricingModel] ?? ""}`} />
              <Row k="Quantity" v={Number(receipt.order.quantity).toLocaleString()} />
              <Row k="Delivery" v={`${receipt.order.delivery_days} days`} />
              <Row k="Expected" v={formatLongDate(new Date(receipt.order.expected_delivery))} />
              <Row k="Placed" v={new Date(receipt.order.created_at).toLocaleString()} />
              <div className="border-t border-border pt-2 mt-2 flex justify-between text-base font-semibold">
                <span>Total paid</span><span>{formatUsd(Number(receipt.order.price))}</span>
              </div>
              <div className="flex justify-end pt-2">
                <Button onClick={downloadReceipt}><Download className="h-4 w-4 mr-1" /> Download PDF</Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function Row({ k, v }: { k: string; v: React.ReactNode }) {
  return <div className="flex justify-between gap-3"><span className="text-muted-foreground">{k}</span><span className="text-right">{v}</span></div>;
}

export function StatusTag({ status }: { status: string }) {
  const map: Record<string, { label: string; cls: string }> = {
    ordered: { label: "Ordered", cls: "bg-red-500/15 text-red-600 dark:text-red-400" },
    in_progress: { label: "In Progress", cls: "bg-red-500/15 text-red-600 dark:text-red-400" },
    completed: { label: "Completed", cls: "bg-green-500/15 text-green-600 dark:text-green-400" },
    revision_requested: { label: "Revision Requested", cls: "bg-orange-500/15 text-orange-600 dark:text-orange-400" },
    cancelled: { label: "Cancelled", cls: "bg-red-500/15 text-red-600 dark:text-red-400" },
    rejected: { label: "Rejected", cls: "bg-amber-900/20 text-amber-800 dark:text-amber-500" },
  };
  const m = map[status] ?? { label: status, cls: "bg-secondary" };
  return <span className={`mt-1 inline-block rounded-full px-2 py-0.5 text-[10px] font-medium ${m.cls}`}>{m.label}</span>;
}
