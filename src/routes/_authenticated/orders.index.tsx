import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { AppShell } from "@/components/AppShell";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { formatUsd } from "@/lib/pricing";
import { extendOrderDelivery, cancelOrderRefund, notifyOverdueIfNeeded } from "@/lib/orders.functions";
import { FileText, Download, RefreshCcw, Lock, CheckCircle2, Clock, AlertCircle, XCircle, PencilLine, Trash2, Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import { listDrafts, deleteDraft, type Draft } from "@/lib/drafts";

export const Route = createFileRoute("/_authenticated/orders/")({
  head: () => ({ meta: [{ title: "My Orders · Submit Tasks" }] }),
  component: OrdersList,
});

type TabKey = "drafts" | "all" | "in_progress" | "completed" | "revision_requested" | "rejected" | "cancelled";
const TABS: { key: TabKey; label: string }[] = [
  { key: "drafts", label: "Drafts" },
  { key: "all", label: "All Orders" },
  { key: "in_progress", label: "In Progress" },
  { key: "completed", label: "Completed" },
  { key: "revision_requested", label: "Revision Requested" },
  { key: "rejected", label: "Rejected" },
  { key: "cancelled", label: "Cancelled" },
];

const STATUS_META: Record<string, { label: string; icon: any; className: string }> = {
  ordered: { label: "Ordered", icon: Clock, className: "bg-secondary text-foreground" },
  in_progress: { label: "In Progress", icon: Clock, className: "bg-primary/10 text-primary" },
  waiting_for_client: { label: "Waiting on You", icon: AlertCircle, className: "bg-warning/20 text-foreground" },
  completed: { label: "Completed", icon: CheckCircle2, className: "bg-green-500/15 text-green-600 dark:text-green-400" },
  revision_requested: { label: "Revision Requested", icon: RefreshCcw, className: "bg-orange-500/15 text-orange-600 dark:text-orange-400" },
  revision_in_progress: { label: "Revision In Progress", icon: RefreshCcw, className: "bg-primary/10 text-primary" },
  cancelled: { label: "Cancelled", icon: XCircle, className: "bg-red-500/15 text-red-600 dark:text-red-400" },
  rejected: { label: "Rejected", icon: XCircle, className: "bg-red-500/15 text-red-600 dark:text-red-400" },
  archived: { label: "Closed", icon: Lock, className: "bg-muted text-muted-foreground" },
};

function matchesTab(status: string, tab: TabKey) {
  if (tab === "all") return true;
  if (tab === "in_progress") return status === "ordered" || status === "in_progress" || status === "waiting_for_client" || status === "revision_in_progress";
  if (tab === "completed") return status === "completed";
  if (tab === "revision_requested") return status === "revision_requested";
  if (tab === "rejected") return status === "rejected";
  if (tab === "cancelled") return status === "cancelled" || status === "archived";
  return true;
}

function daysSince(iso: string) {
  return Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000);
}

function OrdersList() {
  const [tab, setTab] = useState<TabKey>("drafts");
  const [search, setSearch] = useState("");
  const qc = useQueryClient();
  const extend = useServerFn(extendOrderDelivery);
  const cancel = useServerFn(cancelOrderRefund);
  const notify = useServerFn(notifyOverdueIfNeeded);
  const [action, setAction] = useState<{ id: string; kind: "wait" | "cancel" } | null>(null);
  const [busy, setBusy] = useState(false);
  const [drafts, setDrafts] = useState<Draft[]>([]);

  useEffect(() => {
    const refresh = () => setDrafts(listDrafts());
    refresh();
    window.addEventListener("drafts-changed", refresh);
    window.addEventListener("storage", refresh);
    return () => {
      window.removeEventListener("drafts-changed", refresh);
      window.removeEventListener("storage", refresh);
    };
  }, []);

  // Land on "All Orders" tab if the user has no drafts.
  useEffect(() => {
    setTab((cur) => (cur === "drafts" && drafts.length === 0 ? "all" : cur));
  }, [drafts.length]);


  const { data: orders } = useQuery({
    queryKey: ["orders-list"],
    queryFn: async () => {
      const { data } = await supabase.from("orders").select("*").order("created_at", { ascending: false });
      return data ?? [];
    },
  });

  // Trigger overdue notification for any order that is late & still open
  useEffect(() => {
    (orders ?? []).forEach((o: any) => {
      if (!["completed","rejected","cancelled","archived"].includes(o.status) &&
          new Date(o.expected_delivery).getTime() < Date.now()) {
        notify({ data: { orderId: o.id } }).catch(() => {});
      }
    });
  }, [orders, notify]);

  const q = search.trim().toLowerCase();
  const filtered = (orders ?? []).filter((o) => matchesTab(o.status, tab)).filter((o) => {
    if (!q) return true;
    const hay = `${o.title ?? ""} ${o.brief ?? ""} ${o.service_name ?? ""} ${o.order_code ?? ""}`.toLowerCase();
    return hay.includes(q);
  });

  async function confirmAction() {
    if (!action) return;
    setBusy(true);
    try {
      if (action.kind === "wait") {
        await extend({ data: { orderId: action.id } });
        toast.success("We'll deliver within 48 hours");
      } else {
        await cancel({ data: { orderId: action.id } });
        toast.success("Order cancelled & refunded");
      }
      qc.invalidateQueries({ queryKey: ["orders-list"] });
      setAction(null);
    } catch (e: any) { toast.error(e?.message ?? "Failed"); }
    finally { setBusy(false); }
  }

  return (
    <AppShell>
      <h1 className="text-3xl md:text-4xl font-bold">My Orders</h1>

      <div className="mt-6 flex flex-wrap gap-1 border-b border-border overflow-x-auto">
        {TABS.map((t) => (
          <button
            key={t.key}
            onClick={() => setTab(t.key)}
            className={cn(
              "relative px-4 py-3 text-sm font-medium whitespace-nowrap transition-colors",
              tab === t.key ? "text-primary" : "text-muted-foreground hover:text-foreground",
            )}
          >
            {t.label}
            {t.key === "drafts" && drafts.length > 0 && (
              <span className="ml-1 inline-flex min-w-[1.25rem] h-5 items-center justify-center rounded-full bg-primary text-primary-foreground text-[10px] px-1.5 font-semibold">{drafts.length}</span>
            )}
            {tab === t.key && <span className="absolute inset-x-0 -bottom-px h-0.5 bg-primary" />}
          </button>
        ))}
      </div>

      {tab === "drafts" && (
        <div className="mt-6 space-y-4">
          {drafts.map((d) => (
            <Card key={d.slug} className="p-5 md:p-6">
              <div className="flex items-start gap-4">
                <div className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-primary/10 text-primary">
                  <PencilLine className="h-6 w-6" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-start justify-between gap-3 flex-wrap">
                    <div className="min-w-0">
                      <h3 className="text-lg font-semibold truncate">{d.serviceName || d.slug}</h3>
                      <p className="text-xs text-muted-foreground mt-0.5 truncate">{d.title || "Untitled draft"}</p>
                      <span className="inline-flex items-center gap-1 mt-2 rounded-full px-2.5 py-0.5 text-xs font-medium bg-secondary text-foreground">
                        {d.reason === "insufficient_funds" ? "Payment not completed" : "Not submitted"}
                      </span>
                    </div>
                    <p className="text-sm text-muted-foreground shrink-0">
                      {new Date(d.updatedAt).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })}
                    </p>
                  </div>
                  <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <Button asChild className="w-full">
                      <Link to="/order/$slug" params={{ slug: d.slug }}>Resume order</Link>
                    </Button>
                    <Button variant="outline" className="w-full" onClick={() => { deleteDraft(d.slug); toast.success("Draft deleted"); }}>
                      <Trash2 className="mr-2 h-4 w-4" /> Delete draft
                    </Button>
                  </div>
                </div>
              </div>
            </Card>
          ))}
          {drafts.length === 0 && (
            <Card className="p-12 text-center text-sm text-muted-foreground">
              No drafts. Orders you start but don't submit will appear here.
            </Card>
          )}
        </div>
      )}

      {tab !== "drafts" && (

      <div className="mt-6 space-y-4">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search orders by task title or description…"
            className="pl-9"
          />
        </div>

        {filtered.map((o) => {
          const meta = STATUS_META[o.status] ?? STATUS_META.ordered;
          const StatusIcon = meta.icon;
          const revisionUsed = (o.revision_count ?? 0) >= 1;
          const withinRevisionWindow = o.status === "completed" && !revisionUsed && daysSince(o.updated_at ?? o.created_at) < 7;
          const closed = o.status === "archived" || o.status === "cancelled" || (o.status as string) === "rejected" || (o.status === "completed" && !withinRevisionWindow);
          const overdue = !["completed","rejected","cancelled","archived"].includes(o.status) &&
            new Date(o.expected_delivery).getTime() < Date.now();

          return (
            <Card key={o.id} className="p-5 md:p-6">
              <div className="flex items-start gap-4">
                <div className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-primary/10 text-primary">
                  <FileText className="h-6 w-6" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-start justify-between gap-3 flex-wrap">
                    <div className="min-w-0">
                      <Link to="/orders/$id" params={{ id: o.id }} className="block">
                        <h3 className="text-lg font-semibold truncate hover:text-primary">{o.service_name}</h3>
                      </Link>
                      <p className="text-xs text-muted-foreground font-mono mt-0.5">Order ID: #{o.order_code}</p>
                      <span className={cn("inline-flex items-center gap-1 mt-2 rounded-full px-2.5 py-0.5 text-xs font-medium", meta.className)}>
                        <StatusIcon className="h-3 w-3" /> {meta.label}
                      </span>
                      {o.extended_at && !["completed","rejected","cancelled","archived"].includes(o.status) && (
                        <span className="inline-flex items-center gap-1 mt-2 ml-2 rounded-full px-2.5 py-0.5 text-xs font-medium bg-red-500/15 text-red-600 dark:text-red-400">
                          Extended
                        </span>
                      )}
                    </div>
                    <p className="text-sm text-muted-foreground shrink-0">
                      {new Date(o.updated_at ?? o.created_at).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })}
                    </p>
                  </div>

                  <div className="mt-4 grid grid-cols-2 md:grid-cols-3 gap-3 text-sm">
                    {o.quantity != null && o.pricing_model !== "per_project" && (
                      <Stat label={quantityLabel(o.pricing_model)} value={Number(o.quantity).toLocaleString()} />
                    )}
                    <Stat label="Price" value={formatUsd(Number(o.price))} />
                    <Stat
                      label={o.status === "completed" ? "Delivered On" : "Expected"}
                      value={new Date(o.expected_delivery).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })}
                    />
                  </div>

                  {overdue && (
                    <div className="mt-4 rounded-md border border-orange-500/40 bg-orange-500/10 p-3 text-sm">
                      <p className="font-medium text-orange-600 dark:text-orange-400">We apologise for the delayed submission.</p>
                      <p className="text-muted-foreground mt-1">Please choose to wait up to 48 more hours for delivery, or cancel and receive a full refund to your wallet.</p>
                      <div className="mt-3 flex flex-wrap gap-2">
                        <Button size="sm" onClick={() => setAction({ id: o.id, kind: "wait" })}>Wait 48 hours</Button>
                        <Button size="sm" variant="destructive" onClick={() => setAction({ id: o.id, kind: "cancel" })}>Cancel & refund</Button>
                      </div>
                    </div>
                  )}

                  {(o.status === "completed" || o.status === "revision_requested" || o.status === "archived") && (
                    <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <Button variant="outline" className="w-full" disabled={closed && o.status === "archived"}>
                        <Download className="mr-2 h-4 w-4" /> Download Files
                      </Button>
                      {closed ? (
                        <Button disabled className="w-full">
                          <Lock className="mr-2 h-4 w-4" /> Closed
                        </Button>
                      ) : o.status === "revision_requested" ? (
                        <Button disabled className="w-full">
                          <RefreshCcw className="mr-2 h-4 w-4" /> Revision Submitted
                        </Button>
                      ) : revisionUsed ? (
                        <Button disabled className="w-full">Revision Already Used</Button>
                      ) : (
                        <Button asChild className="w-full">
                          <Link to="/orders/$id" params={{ id: o.id }}>
                            <RefreshCcw className="mr-2 h-4 w-4" /> Request Revision
                          </Link>
                        </Button>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </Card>
          );
        })}

        {filtered.length === 0 && (
          <Card className="p-12 text-center text-sm text-muted-foreground">
            No orders in this view yet.
          </Card>
        )}
      </div>
      )}

      <Dialog open={!!action} onOpenChange={(o) => !o && setAction(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {action?.kind === "wait" ? "Are you sure you want to wait 48 hours?" : "Are you sure you want to cancel & refund?"}
            </DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">
            {action?.kind === "wait"
              ? "Your delivery will be extended by 48 hours."
              : "The order will be cancelled and the full amount refunded to your wallet."}
          </p>
          <DialogFooter>
            <Button variant="outline" onClick={() => setAction(null)}>No</Button>
            <Button
              variant={action?.kind === "cancel" ? "destructive" : "default"}
              onClick={confirmAction}
              disabled={busy}
            >
              {busy ? "Working…" : "Yes"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </AppShell>
  );
}

function Stat({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="rounded-lg border border-border bg-secondary/40 px-3 py-2">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="font-semibold text-foreground">{value}</p>
    </div>
  );
}

function quantityLabel(model: string) {
  switch (model) {
    case "per_word": return "Words";
    case "per_slide": return "Slides";
    case "per_minute": return "Minutes";
    case "per_page": return "Pages";
    case "per_image": return "Images";
    default: return "Quantity";
  }
}
