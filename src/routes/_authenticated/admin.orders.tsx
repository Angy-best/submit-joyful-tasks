import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { adminListOrders } from "@/lib/admin.functions";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { formatUsd, formatLongDate, PRICING_LABEL, type PricingModel } from "@/lib/pricing";
import { useMemo, useState } from "react";
import { MoreVertical, Download, Receipt, TableProperties } from "lucide-react";
import { ShareExportMenu } from "@/components/ShareExportMenu";
import { exportListAsPdf, exportListAsXlsx, type ExportColumn } from "@/lib/export-list";
import { generateReceiptPdf } from "@/lib/receipt";
import { preparePdfDownload } from "@/lib/pdf-download";
import { toast } from "sonner";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export const Route = createFileRoute("/_authenticated/admin/orders")({
  component: AdminOrders,
});

type Filter = "ordered" | "all" | "completed" | "cancelled" | "rejected" | "revision_requested" | "overdue_tomorrow" | "extended" | "custom";
type WorkSort = "recent" | "highest" | "due";

// Work that is still on our plate: ordered, being worked on, waiting, or in revision.
const OPEN_WORK = new Set([
  "ordered",
  "in_progress",
  "waiting_for_client",
  "revision_requested",
  "revision_in_progress",
]);

function AdminOrders() {
  const list = useServerFn(adminListOrders);
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<Filter>("ordered");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [receipt, setReceipt] = useState<any | null>(null);
  const [workTableOpen, setWorkTableOpen] = useState(false);
  const [workSort, setWorkSort] = useState<WorkSort>("recent");
  const [showRevisions, setShowRevisions] = useState(true);
  const { data } = useQuery({ queryKey: ["admin-orders"], queryFn: () => list() });

  const filtered = useMemo(() => {
    const today = new Date(); today.setHours(0, 0, 0, 0);
    const tomorrow = new Date(today); tomorrow.setDate(tomorrow.getDate() + 1);
    const notDone = (s: string) => s !== "completed" && s !== "rejected" && s !== "cancelled";

    return (data ?? []).filter((o: any) => {
      if (q && !o.order_code.toLowerCase().includes(q.toLowerCase()) && !o.service_name.toLowerCase().includes(q.toLowerCase())) return false;
      if (filter === "ordered") return OPEN_WORK.has(String(o.status));
      if (filter === "completed") return o.status === "completed";
      if (filter === "cancelled") return o.status === "cancelled";
      if (filter === "rejected") return o.status === "rejected";
      if (filter === "revision_requested") return o.status === "revision_requested";
      if (filter === "overdue_tomorrow") {
        if (!notDone(o.status) || !o.expected_delivery) return false;
        const d = new Date(o.expected_delivery); d.setHours(0, 0, 0, 0);
        return d.getTime() === tomorrow.getTime();
      }
      if (filter === "extended") {
        return !!o.extended_at && notDone(o.status);
      }
      if (filter === "custom") {
        const t = new Date(o.created_at).getTime();
        if (from && t < new Date(from + "T00:00:00").getTime()) return false;
        if (to && t > new Date(to + "T23:59:59").getTime()) return false;
      }
      return true;
    }).sort((a: any, b: any) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
  }, [data, q, filter, from, to]);

  const orderColumns: ExportColumn<any>[] = [
    { key: "order_code", label: "Order code", get: (o) => o.order_code ?? "" },
    { key: "service_name", label: "Service", get: (o) => o.service_name ?? "" },
    { key: "status", label: "Status", get: (o) => String(o.status ?? "").replaceAll("_", " ") },
    { key: "price", label: "Price (USD)", get: (o) => Number(o.price ?? 0).toFixed(2) },
    { key: "expected_delivery", label: "Expected delivery", get: (o) => o.expected_delivery ? new Date(o.expected_delivery).toLocaleDateString() : "" },
    { key: "created_at", label: "Placed", get: (o) => new Date(o.created_at).toLocaleString() },
    { key: "user_id", label: "User ID", get: (o) => o.user_id ?? "" },
  ];
  function shareOrdersPdf() { exportListAsPdf({ title: "Orders", columns: orderColumns, rows: filtered, filename: `orders-${Date.now()}.pdf` }); }
  function shareOrdersXlsx() { exportListAsXlsx({ sheet: "Orders", columns: orderColumns, rows: filtered, filename: `orders-${Date.now()}.xlsx` }); }

  const workTableOrders = useMemo(() => {
    const rows = (data ?? []).filter((order: any) => {
      if (!OPEN_WORK.has(String(order.status))) return false;
      if (!showRevisions && (order.status === "revision_requested" || order.status === "revision_in_progress")) return false;
      return true;
    });
    return rows.sort((a: any, b: any) => {
      if (workSort === "highest") return Number(b.price ?? 0) - Number(a.price ?? 0);
      if (workSort === "due") return new Date(a.expected_delivery).getTime() - new Date(b.expected_delivery).getTime();
      return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
    });
  }, [data, showRevisions, workSort]);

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
    const downloadTarget = preparePdfDownload();
    const name = receipt.profile ? `${receipt.profile.first_name ?? ""} ${receipt.profile.last_name ?? ""}`.trim() : undefined;
    generateReceiptPdf(receipt.order, name, downloadTarget);
  }

  const FILTERS: { key: Filter; label: string }[] = [
    { key: "all", label: "All orders" },
    { key: "ordered", label: "Ordered" },

    { key: "completed", label: "Completed" },
    { key: "cancelled", label: "Cancelled" },
    { key: "rejected", label: "Rejected" },
    { key: "revision_requested", label: "Revision Requested" },
    { key: "overdue_tomorrow", label: "Overdue in one day" },
    { key: "extended", label: "Extended" },
    { key: "custom", label: "Custom" },
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-3">
        <Input placeholder="Search orders…" value={q} onChange={(e) => setQ(e.target.value)} className="max-w-sm" />
        <ShareExportMenu onPdf={shareOrdersPdf} onXlsx={shareOrdersXlsx} />
        {filter === "ordered" && (
          <Button type="button" variant="outline" size="sm" onClick={() => setWorkTableOpen(true)}>
            <TableProperties className="mr-1 h-4 w-4" /> Table view
          </Button>
        )}
        <div className="flex flex-wrap gap-1">
          {FILTERS.map((f) => (
            <Button key={f.key} size="sm" variant={filter === f.key ? "default" : "outline"} onClick={() => setFilter(f.key)}>
              {f.label}
            </Button>
          ))}
        </div>
        {filter === "custom" && (
          <div className="flex flex-wrap items-end gap-2">
            <div><Label className="text-xs">From</Label><Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></div>
            <div><Label className="text-xs">To</Label><Input type="date" value={to} onChange={(e) => setTo(e.target.value)} /></div>
          </div>
        )}
      </div>

      <Card className="divide-y divide-border">
        {filtered.map((o: any, index: number) => (
          <div key={o.id} className="flex flex-wrap items-start justify-between gap-3 p-4">
            <div className="flex min-w-0 gap-2">
              <span className="mt-0.5 text-sm font-medium text-muted-foreground">{index + 1}.</span>
              <div className="min-w-0">
                <Link to="/admin/orders/$id" params={{ id: o.id }} className="font-medium hover:underline">{o.title || o.service_name}</Link>
                <p className="text-xs text-muted-foreground font-mono">{o.service_name} · {o.order_code} · {new Date(o.created_at).toLocaleDateString()}</p>
                <StatusTag status={o.status} />
                {!!o.extended_at && o.status !== "completed" && o.status !== "rejected" && o.status !== "cancelled" && (
                  <span className="ml-1 mt-1 inline-block rounded-full bg-red-500/15 px-2 py-0.5 text-[10px] font-medium text-red-600 dark:text-red-400">Extended</span>
                )}
              </div>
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
              <Row k="Customer" v={receipt.profile ? `${receipt.profile.first_name ?? ""} ${receipt.profile.last_name ?? ""}`.trim() || "Not set" : "Not set"} />
              <Row k="Email" v={receipt.profile?.email ?? "Not set"} />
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

      <Dialog open={workTableOpen} onOpenChange={setWorkTableOpen}>
        <DialogContent className="max-h-[85vh] max-w-6xl overflow-y-auto">
          <DialogHeader><DialogTitle>Ordered work table</DialogTitle></DialogHeader>
          <div className="flex flex-wrap items-center gap-3">
            <Select value={workSort} onValueChange={(value) => setWorkSort(value as WorkSort)}>
              <SelectTrigger className="w-full sm:w-72" aria-label="Sort ordered work"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="recent">Default, most recent first</SelectItem>
                <SelectItem value="highest">Highest amount paid first</SelectItem>
                <SelectItem value="due">Deadline soonest first</SelectItem>
              </SelectContent>
            </Select>
            <label className="flex items-center gap-2 text-sm">
              <Checkbox checked={showRevisions} onCheckedChange={(checked) => setShowRevisions(checked === true)} />
              Include revision requests
            </label>
          </div>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>#</TableHead><TableHead>Task</TableHead><TableHead>Type</TableHead>
                <TableHead>Price paid</TableHead><TableHead>Delivery date</TableHead><TableHead>Time due</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {workTableOrders.map((order: any, index: number) => (
                <TableRow key={order.id}>
                  <TableCell className="text-muted-foreground">{index + 1}</TableCell>
                  <TableCell className="min-w-48 font-medium"><Link to="/admin/orders/$id" params={{ id: order.id }} className="hover:underline">{order.title || order.service_name}</Link></TableCell>
                  <TableCell>{workType(order)}</TableCell>
                  <TableCell>{formatUsd(Number(order.price ?? 0))}</TableCell>
                  <TableCell className="whitespace-nowrap">{new Date(order.expected_delivery).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}</TableCell>
                  <TableCell className="whitespace-nowrap">{timeUntil(order.expected_delivery)}</TableCell>
                </TableRow>
              ))}
              {workTableOrders.length === 0 && <TableRow><TableCell colSpan={6} className="py-10 text-center text-muted-foreground">No matching orders.</TableCell></TableRow>}
            </TableBody>
          </Table>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function workType(order: any) {
  if (order.status === "revision_requested" || order.status === "revision_in_progress") return "Revision requested";
  if (order.extended_at) return "Extended";
  return "Ordered";
}

function timeUntil(value: string) {
  const remaining = new Date(value).getTime() - Date.now();
  if (remaining <= 0) return "Overdue";
  const minutes = Math.floor(remaining / 60_000);
  const days = Math.floor(minutes / 1_440);
  const hours = Math.floor((minutes % 1_440) / 60);
  const mins = minutes % 60;
  return `${days}D ${hours}HRS ${mins}MINS`;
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
    rejected: { label: "Rejected", cls: "bg-red-500/15 text-red-600 dark:text-red-400" },
  };
  const m = map[status] ?? { label: status, cls: "bg-secondary" };
  return <span className={`mt-1 inline-block rounded-full px-2 py-0.5 text-[10px] font-medium ${m.cls}`}>{m.label}</span>;
}
