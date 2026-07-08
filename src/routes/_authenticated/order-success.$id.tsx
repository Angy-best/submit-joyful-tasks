import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { AppShell } from "@/components/AppShell";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { CheckCircle2 } from "lucide-react";
import { formatUsd, formatLongDate } from "@/lib/pricing";

export const Route = createFileRoute("/_authenticated/order-success/$id")({
  head: () => ({ meta: [{ title: "Order placed · Submit Tasks" }] }),
  component: OrderSuccessPage,
});

function OrderSuccessPage() {
  const { id } = Route.useParams();
  const { data: order, isLoading } = useQuery({
    queryKey: ["order-success", id],
    queryFn: async () => {
      const { data } = await supabase.from("orders").select("*").eq("id", id).maybeSingle();
      return data;
    },
  });

  if (isLoading) return <AppShell><p className="text-muted-foreground">Loading…</p></AppShell>;
  if (!order) return <AppShell><p>Order not found.</p></AppShell>;

  return (
    <AppShell>
      <div className="mx-auto max-w-xl">
        <Card className="p-8 text-center">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-green-100 dark:bg-green-950">
            <CheckCircle2 className="h-10 w-10 text-green-600 dark:text-green-400" />
          </div>
          <h1 className="mt-4 font-display text-3xl">Successful</h1>
          <p className="mt-1 text-sm text-muted-foreground">Your order has been placed. Our team will get started shortly.</p>

          <div className="mt-6 grid gap-2 rounded-lg border border-border bg-secondary/40 p-4 text-left text-sm">
            <Row k="Order ID" v={<span className="font-mono">{order.order_code}</span>} />
            <Row k="Service" v={order.service_name} />
            <Row k="Title" v={order.title} />
            {order.pricing_model !== "per_project" && (
              <Row k="Quantity" v={Number(order.quantity).toLocaleString()} />
            )}
            <Row k="Total paid" v={formatUsd(Number(order.price))} />
            <Row k="Delivery date" v={formatLongDate(new Date(order.expected_delivery))} />
          </div>

          <div className="mt-6 flex flex-col gap-2 sm:flex-row sm:justify-center">
            <Link to="/orders/$id" params={{ id: order.id }}>
              <Button variant="outline" className="w-full sm:w-auto">View order</Button>
            </Link>
            <Link to="/services">
              <Button className="w-full sm:w-auto">Place another order</Button>
            </Link>
          </div>
        </Card>
      </div>
    </AppShell>
  );
}

function Row({ k, v }: { k: string; v: React.ReactNode }) {
  return (
    <div className="flex justify-between gap-4">
      <span className="text-muted-foreground">{k}</span>
      <span className="text-right">{v}</span>
    </div>
  );
}
