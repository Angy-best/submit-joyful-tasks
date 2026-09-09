import { createFileRoute, Link } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { MoreVertical } from "lucide-react";
import { adminListTopups, adminResolveTopup, adminOrderBalances, adminRefundBreakdown } from "@/lib/topups.functions";
import { downloadTopupPdf } from "@/lib/topup-receipt";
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
  const [panel, setPanel] = useState<null | "deposits" | "orders" | "refunds">(null);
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
            
          </Card>
        ))}
      </div>

      <DepositsDialog open={panel === "deposits"} onClose={() => setPanel(null)} />
      <OrderBalanceDialog open={panel === "orders"} onClose={() => setPanel(null)} />
      <RefundsDialog open={panel === "refunds"} onClose={() => setPanel(null)} />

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
            { l: "Refund total", v: formatUsd(ov?.refundTotal ?? 0), onClick: () => setPanel("refunds") },
          ].map((c) => (
            <Card
              key={c.l}
              onClick={c.onClick}
              className={`p-4 ${c.onClick ? "cursor-pointer transition hover:border-destructive/50 hover:shadow-sm" : ""}`}
            >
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

// ============ Wallet deposits breakdown ============

function statusTone(status: string) {
  if (status === "credited") return "bg-success/15 text-success";
  if (status === "review") return "bg-orange-500/15 text-orange-500";
  if (status === "rejected") return "bg-destructive/15 text-destructive";
  return "bg-muted text-muted-foreground";
}

function Row({ k, v }: { k: string; v: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[150px_1fr] gap-3 border-b border-border py-2 text-sm last:border-0">
      <span className="text-muted-foreground">{k}</span>
      <span className="break-all font-medium">{v}</span>
    </div>
  );
}

function DepositsDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const qc = useQueryClient();
  const listFn = useServerFn(adminListTopups);
  const resolveFn = useServerFn(adminResolveTopup);
  const [active, setActive] = useState<any>(null);
  const [q, setQ] = useState("");
  const { data: rows } = useQuery({ queryKey: ["admin-topups"], queryFn: () => listFn(), enabled: open });

  // Search across every identifier on a payment: names, emails, wallet ID,
  // funding ID, transaction reference and the gateway ID.
  const term = q.trim().toLowerCase();
  const filtered = (rows ?? []).filter((t: any) => {
    if (!term) return true;
    const hay = [
      t.funding_id, t.provider_ref, t.provider_tx_id, t.status, t.payment_type,
      t.customer_email, t.customer_name, t.amount, t.currency,
      t.profile?.user_code, t.profile?.email, t.profile?.first_name, t.profile?.last_name,
      new Date(t.created_at).toLocaleString(),
    ].filter(Boolean).join(" ").toLowerCase();
    return hay.includes(term);
  });


  async function resolve(id: string, action: "release" | "reject") {
    try {
      await resolveFn({ data: { id, action } });
      toast.success(action === "release" ? "Amount released to the wallet" : "Payment marked as rejected");
      setActive(null);
      qc.invalidateQueries();
    } catch (e: any) { toast.error(e?.message ?? "Could not update this payment"); }
  }

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) { setActive(null); onClose(); } }}>
      <DialogContent className="max-h-[85vh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{active ? "Wallet transaction" : "Wallet deposits"}</DialogTitle>
        </DialogHeader>

        {!active ? (
          <>
          <Input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search name, email, wallet ID, funding ID, reference or FWID"
          />
          <div className="divide-y divide-border">
            {filtered.length === 0 && (
              <p className="py-6 text-center text-sm text-muted-foreground">
                {(rows ?? []).length === 0 ? "No wallet payments yet." : "No payments match this search."}
              </p>
            )}
            {filtered.map((t: any, i: number) => (

              <button key={t.id} onClick={() => setActive(t)} className="flex w-full items-center justify-between gap-3 py-3 text-left hover:bg-secondary/60">
                <div className="flex min-w-0 items-center gap-3">
                  <span className="w-6 shrink-0 font-mono text-xs text-muted-foreground">{i + 1}</span>
                  <div className="min-w-0">
                    <p className="font-display text-xl">{formatUsd(Number(t.amount))}</p>
                    <p className="truncate text-xs text-muted-foreground">
                      {(t.profile?.first_name ?? "") + " " + (t.profile?.last_name ?? "")} · {t.profile?.email ?? t.customer_email ?? "Unmatched"}
                    </p>
                    <p className="text-[11px] text-muted-foreground">{new Date(t.created_at).toLocaleString()}</p>
                  </div>
                </div>
                <span className={`shrink-0 rounded-full px-2 py-1 text-[11px] ${statusTone(t.status)}`}>{t.status}</span>
              </button>
            ))}
          </div>
          </>

        ) : (
          <div>
            <div className="flex items-center justify-between">
              <Button variant="outline" size="sm" onClick={() => setActive(null)}>Back</Button>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="ghost" size="icon" aria-label="More actions"><MoreVertical className="h-4 w-4" /></Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem onClick={() => downloadTopupPdf(active)}>Download details (PDF)</DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
            <p className="mt-3 font-display text-3xl">{formatUsd(Number(active.amount))}</p>
            <div className="mt-3">
              <Row k="Funding ID" v={active.funding_id} />
              <Row k="Selected amount" v={`${formatUsd(Number(active.amount))} ${active.currency ?? "USD"}`} />
              <Row k="Amount received" v={active.amount_paid != null ? `${active.amount_paid} ${active.currency_paid ?? ""}` : "Not received yet"} />
              <Row k="Payment status" v={active.status} />
              <Row k="Payment type" v={active.payment_type ?? "N/A"} />
              <Row k="FWID ID" v={active.provider_tx_id ?? "N/A"} />
              <Row k="Transaction reference" v={active.provider_ref ?? "N/A"} />
              <Row k="Customer" v={`${active.profile?.first_name ?? ""} ${active.profile?.last_name ?? ""}`.trim() || active.customer_name || "Unmatched"} />
              <Row k="Email" v={active.profile?.email ?? active.customer_email ?? "N/A"} />
              <Row k="Wallet ID" v={active.profile?.user_code ?? "N/A"} />
              <Row k="Balance after" v={active.balance_after != null ? formatUsd(Number(active.balance_after)) : "N/A"} />
              <Row k="Created" v={new Date(active.created_at).toLocaleString()} />
              <Row k="Credited" v={active.credited_at ? new Date(active.credited_at).toLocaleString() : "Not credited"} />
              {active.review_reason && <Row k="Review note" v={active.review_reason} />}
            </div>
            {active.status === "review" && (
              <div className="mt-4 flex gap-2">
                <Button size="sm" onClick={() => resolve(active.id, "release")} disabled={!active.user_id}>Resolved, release amount</Button>
                <Button size="sm" variant="outline" className="border-destructive text-destructive hover:bg-destructive/10 hover:text-destructive" onClick={() => resolve(active.id, "reject")}>
                  Reject payment
                </Button>
              </div>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

// ============ Refund total breakdown ============

function RefundsDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const listFn = useServerFn(adminRefundBreakdown);
  const [active, setActive] = useState<any>(null);
  const { data } = useQuery({ queryKey: ["admin-refund-breakdown"], queryFn: () => listFn(), enabled: open });
  const rows = data?.rows ?? [];

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) { setActive(null); onClose(); } }}>
      <DialogContent className="max-h-[85vh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{active ? "Refund details" : "Refund total"}</DialogTitle>
        </DialogHeader>

        {!active ? (
          <>
            <div className="border-b border-border pb-4">
              <p className="text-xs uppercase tracking-wide text-muted-foreground">Total refunded</p>
              <p className="mt-1 font-display text-4xl">{formatUsd(Number(data?.total ?? 0))}</p>
            </div>
            <div className="divide-y divide-border">
              {rows.length === 0 && <p className="py-6 text-center text-sm text-muted-foreground">No refunds yet.</p>}
              {rows.map((r: any, i: number) => (
                <button key={r.id} onClick={() => setActive(r)} className="flex w-full items-center justify-between gap-3 py-3 text-left hover:bg-secondary/60">
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="w-6 shrink-0 font-mono text-xs text-muted-foreground">{i + 1}</span>
                    <div className="min-w-0">
                      <p className="font-display text-xl">{formatUsd(Number(r.amount))}</p>
                      <p className="truncate text-xs text-muted-foreground">
                        {r.order?.service_name ?? r.description ?? "Wallet refund"} · {(r.profile?.first_name ?? "") + " " + (r.profile?.last_name ?? "")} · {r.profile?.email ?? "N/A"}
                      </p>
                      <p className="text-[11px] text-muted-foreground">{new Date(r.created_at).toLocaleString()}</p>
                    </div>
                  </div>
                  <span className="shrink-0 rounded-full bg-destructive/15 px-2 py-1 text-[11px] text-destructive">
                    {r.order?.status ?? "refund"}
                  </span>
                </button>
              ))}
            </div>
          </>
        ) : (
          <div>
            <Button variant="outline" size="sm" onClick={() => setActive(null)}>Back</Button>
            <div className="mt-4">
              <p className="text-xs uppercase tracking-wide text-muted-foreground">Refunded amount</p>
              <p className="mt-1 font-display text-4xl">{formatUsd(Number(active.amount))}</p>
            </div>
            <div className="mt-4">
              <Row k="Service" v={active.order?.service_name ?? "Wallet refund"} />
              <Row k="Task" v={active.order?.title ?? "N/A"} />
              <Row k="Order code" v={active.order?.order_code ?? "N/A"} />
              <Row k="Category" v={active.order?.category ?? "N/A"} />
              <Row k="Order status" v={active.order?.status ?? "N/A"} />
              <Row k="Customer" v={`${active.profile?.first_name ?? ""} ${active.profile?.last_name ?? ""}`.trim() || "N/A"} />
              <Row k="Email" v={active.profile?.email ?? "N/A"} />
              <Row k="Wallet ID" v={active.profile?.user_code ?? "N/A"} />
              <Row k="Country" v={active.profile?.country ?? "N/A"} />
              <Row k="Phone" v={active.profile?.phone ?? "N/A"} />
              <Row k="Refund reference" v={active.description ?? "N/A"} />
              <Row k="Balance after refund" v={active.balance_after != null ? formatUsd(Number(active.balance_after)) : "N/A"} />
              <Row k="Refunded" v={new Date(active.created_at).toLocaleString()} />
              {active.order && <Row k="Expected delivery" v={new Date(active.order.expected_delivery).toLocaleString()} />}
            </div>
            {active.order && (
              <div className="mt-4">
                <Button asChild size="sm">
                  <Link to="/admin/orders/$id" params={{ id: active.order.id }}>Show task information</Link>
                </Button>
              </div>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

// ============ Order balance breakdown ============

function OrderBalanceDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const listFn = useServerFn(adminOrderBalances);
  const [active, setActive] = useState<any>(null);
  const { data: rows } = useQuery({ queryKey: ["admin-order-balances"], queryFn: () => listFn(), enabled: open });

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) { setActive(null); onClose(); } }}>
      <DialogContent className="max-h-[85vh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{active ? "Order record" : "Order balance"}</DialogTitle>
        </DialogHeader>

        {!active ? (
          <div className="divide-y divide-border">
            {(rows ?? []).length === 0 && <p className="py-6 text-center text-sm text-muted-foreground">No orders yet.</p>}
            {(rows ?? []).map((o: any, i: number) => (
              <button key={o.id} onClick={() => setActive(o)} className="flex w-full items-center justify-between gap-3 py-3 text-left hover:bg-secondary/60">
                <div className="flex min-w-0 items-center gap-3">
                  <span className="w-6 shrink-0 font-mono text-xs text-muted-foreground">{i + 1}</span>
                  <div className="min-w-0">
                    <p className="font-display text-xl">{formatUsd(Number(o.price))}</p>
                    <p className="truncate text-xs text-muted-foreground">
                      {o.service_name} · {(o.profile?.first_name ?? "") + " " + (o.profile?.last_name ?? "")} · {o.profile?.email ?? "N/A"}
                    </p>
                    <p className="text-[11px] text-muted-foreground">{new Date(o.created_at).toLocaleString()}</p>
                  </div>
                </div>
                <span className="shrink-0 rounded-full bg-muted px-2 py-1 text-[11px] text-muted-foreground">{o.status}</span>
              </button>
            ))}
          </div>
        ) : (
          <div>
            <Button variant="outline" size="sm" onClick={() => setActive(null)}>Back</Button>
            <p className="mt-3 font-display text-3xl">{formatUsd(Number(active.price))}</p>
            <div className="mt-3">
              <Row k="Order code" v={active.order_code} />
              <Row k="Task" v={active.title} />
              <Row k="Service" v={active.service_name} />
              <Row k="Status" v={active.status} />
              <Row k="Subtotal" v={active.subtotal != null ? formatUsd(Number(active.subtotal)) : "N/A"} />
              <Row k="Discount" v={formatUsd(Number(active.discount_amount ?? 0))} />
              <Row k="Coupon" v={active.coupon_code ?? "None"} />
              <Row k="Tax" v={formatUsd(Number(active.tax_amount ?? 0))} />
              <Row k="Total paid" v={formatUsd(Number(active.price))} />
              <Row k="Customer" v={`${active.profile?.first_name ?? ""} ${active.profile?.last_name ?? ""}`.trim() || "N/A"} />
              <Row k="Email" v={active.profile?.email ?? "N/A"} />
              <Row k="Wallet ID" v={active.profile?.user_code ?? "N/A"} />
              <Row k="Ordered" v={new Date(active.created_at).toLocaleString()} />
              <Row k="Expected delivery" v={new Date(active.expected_delivery).toLocaleString()} />
            </div>
            <div className="mt-4">
              <Button asChild size="sm">
                <Link to="/admin/orders/$id" params={{ id: active.id }}>Show task information</Link>
              </Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
