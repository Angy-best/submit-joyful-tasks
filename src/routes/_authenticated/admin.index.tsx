import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { adminStats } from "@/lib/admin.functions";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatUsd } from "@/lib/pricing";
import { ShoppingBag, Users, Wallet, TrendingUp, TrendingDown } from "lucide-react";
import { useMemo, useState } from "react";

export const Route = createFileRoute("/_authenticated/admin/")({
  component: AdminOverview,
});

type Preset = "today" | "week" | "month" | "all" | "custom";

function rangeFor(preset: Preset, from: string, to: string): { from?: string; to?: string } {
  const now = new Date();
  const start = new Date(now); start.setHours(0, 0, 0, 0);
  const end = new Date(now); end.setHours(23, 59, 59, 999);
  if (preset === "today") return { from: start.toISOString(), to: end.toISOString() };
  if (preset === "week") { const s = new Date(start); s.setDate(s.getDate() - 6); return { from: s.toISOString(), to: end.toISOString() }; }
  if (preset === "month") { const s = new Date(start); s.setDate(s.getDate() - 29); return { from: s.toISOString(), to: end.toISOString() }; }
  if (preset === "custom") return {
    from: from ? new Date(from + "T00:00:00").toISOString() : undefined,
    to: to ? new Date(to + "T23:59:59").toISOString() : undefined,
  };
  return {};
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-3">
      <h2 className="font-display text-xl">{title}</h2>
      {children}
    </section>
  );
}

function CollapsibleRankList({ items, valueLabel, format }: { items: any[]; valueLabel: string; format?: (v: any) => string }) {
  const [showAll, setShowAll] = useState(false);
  if (!items || items.length === 0) return <p className="text-sm text-muted-foreground">No data yet.</p>;
  const visible = showAll ? items : items.slice(0, 3);
  return (
    <div className="space-y-2">
      <Card className="divide-y divide-border">
        {visible.map((it, idx) => {
          const val = it.count ?? it.total ?? it.price;
          return (
            <div key={(it.id ?? it.name ?? idx) + String(idx)} className="flex items-center justify-between gap-3 p-3">
              <div className="flex items-center gap-3 min-w-0">
                <span className="w-6 shrink-0 text-xs font-mono text-muted-foreground">{idx + 1}</span>
                <span className="truncate">{it.name}</span>
                {it.user && <span className="text-xs text-muted-foreground truncate">· {it.user}</span>}
              </div>
              <span className="text-sm font-medium tabular-nums shrink-0">
                {format ? format(val) : val}
                <span className="ml-1 text-xs text-muted-foreground">{valueLabel}</span>
              </span>
            </div>
          );
        })}
      </Card>
      {items.length > 3 && (
        <Button variant="outline" size="sm" onClick={() => setShowAll((v) => !v)} className="border-destructive text-destructive hover:bg-destructive/10 hover:text-destructive">
          {showAll ? "Minimize" : `See all (${items.length})`}
        </Button>
      )}
    </div>
  );
}

function GrowthCard({ label, value }: { label: string; value: number }) {
  const positive = value >= 0;
  const Icon = positive ? TrendingUp : TrendingDown;
  return (
    <Card className="p-4">
      <p className="text-xs uppercase tracking-wide text-muted-foreground">{label}</p>
      <div className="mt-1 flex items-center gap-2">
        <Icon className={`h-4 w-4 ${positive ? "text-green-500" : "text-red-500"}`} />
        <p className={`font-display text-xl ${positive ? "text-green-600 dark:text-green-400" : "text-red-600 dark:text-red-400"}`}>
          {positive ? "+" : ""}{value.toFixed(1)}%
        </p>
      </div>
    </Card>
  );
}

function AdminOverview() {
  const stats = useServerFn(adminStats);
  const [preset, setPreset] = useState<Preset>("all");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const range = useMemo(() => rangeFor(preset, from, to), [preset, from, to]);
  const { data } = useQuery({ queryKey: ["admin-stats", range.from, range.to], queryFn: () => stats({ data: range }) });

  const isAll = preset === "all";
  const [panel, setPanel] = useState<null | "deposits" | "orders">(null);
  const totals = [
    {
      l: "Total wallet deposited (all-time)",
      v: formatUsd(data?.depositsAllTime ?? data?.deposits ?? 0),
      i: Wallet,
      onClick: () => setPanel("deposits"),
    },
    { l: "Total order balance", v: formatUsd((data as any)?.orderBalance ?? 0), i: Wallet, onClick: () => setPanel("orders") },
    { l: "Total users", v: (isAll ? data?.totalUsers : data?.userCount) ?? 0, i: Users },
    { l: "Total orders", v: data?.orderCount ?? 0, i: ShoppingBag },
  ];

  const ov = data?.overview;
  const g = data?.growth;

  return (
    <div className="space-y-8">
      <Card className="p-4">
        <div className="flex flex-wrap items-end gap-3">
          <div className="flex flex-wrap gap-1">
            {(["today","week","month","all","custom"] as Preset[]).map((p) => (
              <Button key={p} variant={preset === p ? "default" : "outline"} size="sm" onClick={() => setPreset(p)}>
                {p === "all" ? "All time" : p === "week" ? "Last 7d" : p === "month" ? "Last 30d" : p.charAt(0).toUpperCase() + p.slice(1)}
              </Button>
            ))}
          </div>
          {preset === "custom" && (
            <div className="flex flex-wrap items-end gap-2">
              <div><Label className="text-xs">From</Label><Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></div>
              <div><Label className="text-xs">To</Label><Input type="date" value={to} onChange={(e) => setTo(e.target.value)} /></div>
            </div>
          )}
        </div>
      </Card>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        {totals.map(({ l, v, i: Icon, onClick }: any) => (
          <Card
            key={l}
            onClick={onClick}
            className={`p-5 ${onClick ? "cursor-pointer transition hover:border-destructive/50 hover:shadow-sm" : ""}`}
          >
            <div className="flex items-center justify-between">
              <p className="text-xs uppercase tracking-wide text-muted-foreground">{l}</p>
              <Icon className="h-4 w-4 text-muted-foreground" />
            </div>
            <p className="mt-2 font-display text-3xl">{v}</p>
            {onClick && <p className="mt-1 text-xs text-destructive">Tap to view breakdown</p>}
          </Card>
        ))}
      </div>

      <DepositsDialog open={panel === "deposits"} onClose={() => setPanel(null)} />
      <OrderBalanceDialog open={panel === "orders"} onClose={() => setPanel(null)} />

      {/* Overview counts */}
      <Section title="Overview (Number of)">
        <div className="grid gap-3 md:grid-cols-3 lg:grid-cols-4">
          {[
            { l: "Completed orders", v: data?.completed ?? 0 },
            { l: "Revision requests", v: ov?.revisionRequests ?? 0 },
            { l: "Cancelled orders", v: ov?.cancelled ?? 0 },
            { l: "Pending orders", v: ov?.pending ?? 0 },
            { l: "Rejected orders", v: ov?.rejected ?? 0 },
            { l: "Overdue orders", v: ov?.overdue ?? 0 },
            { l: "Total files uploaded", v: ov?.totalFilesUploaded ?? 0 },
            { l: "Refund total", v: formatUsd(ov?.refundTotal ?? 0) },
          ].map((c) => (
            <Card key={c.l} className="p-4">
              <p className="text-xs uppercase tracking-wide text-muted-foreground">{c.l}</p>
              <p className="mt-1 font-display text-xl">{c.v}</p>
            </Card>
          ))}
        </div>
      </Section>

      {/* Rankings */}
      <Section title="Most Ordered Task">
        <CollapsibleRankList items={data?.mostOrderedTasks ?? []} valueLabel="orders" />
      </Section>

      <Section title="Most Ordered Category">
        <CollapsibleRankList items={data?.mostOrderedCategories ?? []} valueLabel="orders" />
      </Section>

      <Section title="Tasks with Most Revisions">
        <CollapsibleRankList items={data?.tasksWithMostRevisions ?? []} valueLabel="revisions" />
      </Section>

      <Section title="Customers with Most Orders">
        <CollapsibleRankList items={data?.customersByOrders ?? []} valueLabel="orders" />
      </Section>

      <Section title="Highest Spending Customers">
        <CollapsibleRankList items={data?.customersBySpend ?? []} valueLabel="" format={(v) => formatUsd(Number(v))} />
      </Section>

      <Section title="Largest Orders Ever">
        <CollapsibleRankList items={data?.largestOrders ?? []} valueLabel="" format={(v) => formatUsd(Number(v))} />
      </Section>

      <Section title="Smallest Orders Ever">
        <CollapsibleRankList items={data?.leastOrders ?? []} valueLabel="" format={(v) => formatUsd(Number(v))} />
      </Section>

      <Section title="Highest Chosen Payment Gateway">
        <CollapsibleRankList items={data?.paymentGateways ?? []} valueLabel="deposits" />
      </Section>

      {/* Growth */}
      <Section title="Growth Analytics (month over month)">
        <div className="grid gap-3 md:grid-cols-3 lg:grid-cols-5">
          <GrowthCard label="Monthly growth" value={g?.monthly ?? 0} />
          <GrowthCard label="Customer growth" value={g?.customers ?? 0} />
          <GrowthCard label="Revenue growth" value={g?.revenue ?? 0} />
          <GrowthCard label="Order growth" value={g?.orders ?? 0} />
          <GrowthCard label="Returning customer growth" value={g?.returning ?? 0} />
        </div>
      </Section>

      {/* Leaderboards */}
      <h2 className="font-display text-2xl">Leaderboards</h2>

      <Section title="Top Customers by Orders">
        <CollapsibleRankList items={data?.top10CustomersByOrders ?? []} valueLabel="orders" />
      </Section>
      <Section title="Top Customers by Spending">
        <CollapsibleRankList items={data?.top10CustomersBySpend ?? []} valueLabel="" format={(v) => formatUsd(Number(v))} />
      </Section>
      <Section title="Top Highest Revenue Services">
        <CollapsibleRankList items={data?.top10ServicesRevenue ?? []} valueLabel="" format={(v) => formatUsd(Number(v))} />
      </Section>
      <Section title="Top Countries">
        <CollapsibleRankList items={data?.top10Countries ?? []} valueLabel="users" />
      </Section>
      <Section title="Top Payment Methods">
        <CollapsibleRankList items={data?.top10PaymentMethods ?? []} valueLabel="deposits" />
      </Section>
    </div>
  );
}
