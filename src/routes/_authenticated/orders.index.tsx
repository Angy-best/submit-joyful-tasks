import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { AppShell } from "@/components/AppShell";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { formatUsd } from "@/lib/pricing";
import { FileText, Download, RefreshCcw, Lock, CheckCircle2, Clock, AlertCircle } from "lucide-react";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/orders/")({
  head: () => ({ meta: [{ title: "My Orders — Submit Tasks" }] }),
  component: OrdersList,
});

type TabKey = "all" | "in_progress" | "completed" | "revision_requested" | "closed";
const TABS: { key: TabKey; label: string }[] = [
  { key: "all", label: "All Orders" },
  { key: "in_progress", label: "In Progress" },
  { key: "completed", label: "Completed" },
  { key: "revision_requested", label: "Revision Requested" },
  { key: "closed", label: "Closed" },
];

const STATUS_META: Record<string, { label: string; icon: any; className: string }> = {
  ordered: { label: "Ordered", icon: Clock, className: "bg-secondary text-foreground" },
  in_progress: { label: "In Progress", icon: Clock, className: "bg-primary/10 text-primary" },
  waiting_for_client: { label: "Waiting on You", icon: AlertCircle, className: "bg-warning/20 text-foreground" },
  completed: { label: "Completed", icon: CheckCircle2, className: "bg-success/15 text-success" },
  revision_requested: { label: "Revision Requested", icon: RefreshCcw, className: "bg-warning/20 text-foreground" },
  revision_in_progress: { label: "Revision In Progress", icon: RefreshCcw, className: "bg-primary/10 text-primary" },
  cancelled: { label: "Cancelled", icon: Lock, className: "bg-muted text-muted-foreground" },
  archived: { label: "Closed", icon: Lock, className: "bg-muted text-muted-foreground" },
};

function matchesTab(status: string, tab: TabKey) {
  if (tab === "all") return true;
  if (tab === "in_progress") return status === "ordered" || status === "in_progress" || status === "waiting_for_client" || status === "revision_in_progress";
  if (tab === "completed") return status === "completed";
  if (tab === "revision_requested") return status === "revision_requested";
  if (tab === "closed") return status === "archived" || status === "cancelled";
  return true;
}

function daysSince(iso: string) {
  return Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000);
}

function OrdersList() {
  const [tab, setTab] = useState<TabKey>("all");
  const { data: orders } = useQuery({
    queryKey: ["orders-list"],
    queryFn: async () => {
      const { data } = await supabase.from("orders").select("*").order("created_at", { ascending: false });
      return data ?? [];
    },
  });

  const filtered = (orders ?? []).filter((o) => matchesTab(o.status, tab));

  return (
    <AppShell>
      <h1 className="text-3xl md:text-4xl font-bold">My Orders</h1>

      {/* Tabs */}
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
            {tab === t.key && <span className="absolute inset-x-0 -bottom-px h-0.5 bg-primary" />}
          </button>
        ))}
      </div>

      <div className="mt-6 space-y-4">
        {filtered.map((o) => {
          const meta = STATUS_META[o.status] ?? STATUS_META.ordered;
          const StatusIcon = meta.icon;
          const revisionUsed = (o.revision_count ?? 0) >= 1;
          const withinRevisionWindow = o.status === "completed" && !revisionUsed && daysSince(o.updated_at ?? o.created_at) < 7;
          const closed = o.status === "archived" || o.status === "cancelled" || (o.status === "completed" && !withinRevisionWindow);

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
                    </div>
                    <p className="text-sm text-muted-foreground shrink-0">
                      {new Date(o.updated_at ?? o.created_at).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })}
                    </p>
                  </div>

                  {/* Stats row */}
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

                  {/* Actions */}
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
