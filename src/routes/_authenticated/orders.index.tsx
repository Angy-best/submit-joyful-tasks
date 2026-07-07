import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { AppShell } from "@/components/AppShell";
import { Card } from "@/components/ui/card";
import { formatUsd } from "@/lib/pricing";

export const Route = createFileRoute("/_authenticated/orders/")({
  head: () => ({ meta: [{ title: "Order History — Submit Tasks" }] }),
  component: OrdersList,
});

const STATUS_STYLES: Record<string, string> = {
  ordered: "bg-secondary text-foreground",
  in_progress: "bg-primary/10 text-primary",
  waiting_for_client: "bg-warning/20 text-warning-foreground",
  completed: "bg-success/20 text-foreground",
  revision_requested: "bg-warning/20 text-warning-foreground",
  revision_in_progress: "bg-warning/20 text-warning-foreground",
  cancelled: "bg-destructive/10 text-destructive",
  archived: "bg-muted text-muted-foreground",
};

function OrdersList() {
  const { data: orders } = useQuery({
    queryKey: ["orders-list"],
    queryFn: async () => {
      const { data } = await supabase.from("orders").select("*").order("created_at", { ascending: false });
      return data ?? [];
    },
  });

  return (
    <AppShell>
      <h1 className="font-display text-4xl">Order History</h1>
      <Card className="mt-6 divide-y divide-border">
        {(orders ?? []).map((o) => (
          <Link key={o.id} to="/orders/$id" params={{ id: o.id }} className="flex items-center justify-between p-4 hover:bg-secondary/50">
            <div>
              <p className="font-medium">{o.service_name}</p>
              <p className="text-xs text-muted-foreground font-mono">{o.order_code} · {new Date(o.created_at).toLocaleDateString()}</p>
              <p className="text-xs text-muted-foreground truncate max-w-xs">{o.title}</p>
            </div>
            <div className="text-right">
              <span className={`inline-block rounded-full px-2 py-0.5 text-xs capitalize ${STATUS_STYLES[o.status] ?? ""}`}>{o.status.replaceAll("_", " ")}</span>
              <p className="mt-1 text-sm font-medium">{formatUsd(Number(o.price))}</p>
            </div>
          </Link>
        ))}
        {(!orders || orders.length === 0) && (
          <div className="p-10 text-center text-sm text-muted-foreground">No orders yet.</div>
        )}
      </Card>
    </AppShell>
  );
}
