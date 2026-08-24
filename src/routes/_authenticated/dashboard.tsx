import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { AppShell, useProfile } from "@/components/AppShell";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { formatUsd } from "@/lib/pricing";
import { ArrowRight, Plus, ShoppingBag, Clock, CheckCircle2, RefreshCcw, XCircle } from "lucide-react";

export const Route = createFileRoute("/_authenticated/dashboard")({
  head: () => ({
    meta: [
      { title: "Dashboard · Submit Tasks" },
      { name: "description", content: "Your Submit Tasks dashboard: track active orders, completed deliveries, revisions and your wallet balance in one place." },
      { property: "og:title", content: "Dashboard · Submit Tasks" },
      { property: "og:description", content: "Track active orders, deliveries, revisions and your wallet balance." },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: Dashboard,
});

function Dashboard() {
  const { data: profile } = useProfile();
  const { data: orders } = useQuery({
    queryKey: ["my-orders-summary"],
    queryFn: async () => {
      const { data } = await supabase.from("orders").select("id, order_code, service_name, status, price, expected_delivery, created_at").order("created_at", { ascending: false });
      return data ?? [];
    },
  });

  const total = orders?.length ?? 0;
  const inProgress = orders?.filter(o => o.status === "in_progress" || o.status === "ordered" || o.status === "waiting_for_client").length ?? 0;
  const completed = orders?.filter(o => o.status === "completed" || o.status === "archived").length ?? 0;
  const revisions = orders?.filter(o => o.status === "revision_requested" || o.status === "revision_in_progress").length ?? 0;
  const rejected = orders?.filter(o => String(o.status) === "rejected").length ?? 0;
  const cancelled = orders?.filter(o => o.status === "cancelled").length ?? 0;

  return (
    <AppShell>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm text-muted-foreground">Welcome back,</p>
          <h1 className="font-display text-4xl">{profile?.first_name ?? "there"} 👋</h1>
        </div>
        <Link to="/services"><Button size="lg"><Plus className="mr-1 h-4 w-4" /> Order Now</Button></Link>
      </div>

      <div className="mt-8 grid gap-4 md:grid-cols-3">
        <Card className="p-5">
          <p className="text-xs uppercase tracking-wide text-muted-foreground">User Info</p>
          <p className="mt-2 font-display text-xl">{profile?.first_name} {profile?.last_name}</p>
          <p className="text-sm text-muted-foreground">{profile?.email}</p>
          <p className="text-sm text-muted-foreground">{profile?.country}</p>
          <p className="mt-3 text-xs text-muted-foreground">ID: <span className="font-mono">{profile?.user_code}</span></p>
        </Card>
        <Card className="p-5 bg-primary text-primary-foreground">
          <p className="text-xs uppercase tracking-wide opacity-80">Wallet Balance</p>
          <p className="mt-2 font-display text-4xl">{formatUsd(Number(profile?.wallet_balance ?? 0))}</p>
          <Link to="/wallet"><Button variant="secondary" size="sm" className="mt-4">Add Funds</Button></Link>
        </Card>
        <Card className="p-5">
          <p className="text-xs uppercase tracking-wide text-muted-foreground">Quick Actions</p>
          <div className="mt-3 grid grid-cols-2 gap-2 text-sm">
            <Link className="rounded-md border border-border px-3 py-2 hover:bg-secondary" to="/services">Order Now</Link>
            <Link className="rounded-md border border-border px-3 py-2 hover:bg-secondary" to="/orders">Orders</Link>
            <Link className="rounded-md border border-border px-3 py-2 hover:bg-secondary" to="/messages">Messages</Link>
            <Link className="rounded-md border border-border px-3 py-2 hover:bg-secondary" to="/support">Support</Link>
          </div>
        </Card>
      </div>

      <div className="mt-6 grid gap-4 md:grid-cols-3">
        <MetricCard label="Total Orders" value={total} icon={ShoppingBag} />
        <MetricCard label="In Progress" value={inProgress} icon={Clock} />
        <MetricCard label="Completed" value={completed} icon={CheckCircle2} />
        <MetricCard label="Revision Requests" value={revisions} icon={RefreshCcw} />
        <MetricCard label="Rejected" value={rejected} icon={XCircle} />
        <MetricCard label="Cancelled" value={cancelled} icon={XCircle} />
      </div>

      <RecentOrders orders={orders ?? []} />
    </AppShell>
  );
}

function RecentOrders({ orders }: { orders: any[] }) {
  const [showAll, setShowAll] = useState(false);
  const visible = showAll ? orders : orders.slice(0, 3);
  const hiddenCount = Math.max(0, orders.length - 3);
  return (
    <div className="mt-8">
      <div className="flex items-center justify-between">
        <h2 className="font-display text-2xl">Recent orders</h2>
        <Link to="/orders" className="text-sm text-muted-foreground hover:text-foreground inline-flex items-center gap-1">
          View all <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>
      <Card className="mt-3 divide-y divide-border">
        {visible.map((o) => (
          <Link key={o.id} to="/orders/$id" params={{ id: o.id }} className="flex items-center justify-between p-4 hover:bg-secondary/50">
            <div className="min-w-0">
              <p className="font-medium break-words">{o.service_name}</p>
              <p className="text-xs text-muted-foreground font-mono">{o.order_code}</p>
            </div>
            <div className="text-right">
              <p className="text-sm font-medium">{formatUsd(Number(o.price))}</p>
              <p className="text-xs text-muted-foreground capitalize">{o.status.replaceAll("_", " ")}</p>
            </div>
          </Link>
        ))}
        {orders.length === 0 && (
          <div className="p-10 text-center text-sm text-muted-foreground">
            No orders yet. <Link to="/services" className="text-foreground underline">Place your first order</Link>.
          </div>
        )}
      </Card>
      {hiddenCount > 0 && (
        <div className="mt-3">
          <Button
            variant="outline"
            size="sm"
            className="border-red-500 text-red-600 hover:bg-red-500/10 hover:text-red-600"
            onClick={() => setShowAll((v) => !v)}
          >
            {showAll ? "Show less" : `See all (${orders.length})`}
          </Button>
        </div>
      )}
    </div>
  );
}

function MetricCard({ label, value, icon: Icon }: any) {
  return (
    <Card className="p-4">
      <div className="flex items-center justify-between">
        <p className="text-xs uppercase tracking-wide text-muted-foreground">{label}</p>
        <Icon className="h-4 w-4 text-muted-foreground" />
      </div>
      <p className="mt-2 font-display text-3xl">{value}</p>
    </Card>
  );
}
