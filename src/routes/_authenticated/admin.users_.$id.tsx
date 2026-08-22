import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { adminUserDetail } from "@/lib/admin.functions";
import { Card } from "@/components/ui/card";
import { formatUsd } from "@/lib/pricing";
import { ArrowLeft } from "lucide-react";

export const Route = createFileRoute("/_authenticated/admin/users_/$id")({
  component: AdminUserDetailPage,
});

function AdminUserDetailPage() {
  const { id } = Route.useParams();
  const fn = useServerFn(adminUserDetail);
  const { data, isLoading } = useQuery({
    queryKey: ["admin-user", id],
    queryFn: () => fn({ data: { userId: id } }),
  });

  if (isLoading) return <p className="text-sm text-muted-foreground">Loading…</p>;
  if (!data?.profile) return <p>User not found.</p>;
  const p = data.profile;

  return (
    <div className="space-y-6">
      <Link to="/admin/users" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="h-3 w-3" /> All users
      </Link>

      <Card className="p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="font-display text-2xl">{p.first_name} {p.last_name}</h2>
            <p className="text-sm text-muted-foreground">{p.email}</p>
            <p className="text-xs font-mono text-muted-foreground">{p.user_code} · {p.country ?? "—"} · {p.phone ?? "—"}</p>
          </div>
          <div className="text-right text-sm">
            <p className="text-xs uppercase tracking-wide text-muted-foreground">Wallet</p>
            <p className="font-display text-2xl">{formatUsd(Number(p.wallet_balance ?? 0))}</p>
          </div>
        </div>
        <div className="mt-4 grid gap-3 sm:grid-cols-3 text-sm">
          <Stat label="Total deposited" value={formatUsd(data.totals.deposits)} />
          <Stat label="Total spent" value={formatUsd(data.totals.spent)} />
          <Stat label="Orders placed" value={String(data.totals.orderCount)} />
        </div>
      </Card>

      {(data as any).history?.length > 0 && (
        <div>
          <h3 className="font-display text-lg mb-2">Former details</h3>
          <Card className="divide-y divide-border">
            {(data as any).history.map((h: any) => (
              <div key={h.id} className="grid gap-1 p-4 text-sm">
                <p className="text-xs uppercase tracking-wide text-muted-foreground">{String(h.field)}</p>
                <p className="break-words">
                  <span className="text-muted-foreground line-through">{h.old_value ?? "Not set"}</span>
                  <span className="mx-2 text-muted-foreground">to</span>
                  <span className="font-medium">{h.new_value}</span>
                </p>
                <p className="text-xs text-muted-foreground">Changed {new Date(h.created_at).toLocaleString()}</p>
              </div>
            ))}
          </Card>
        </div>
      )}

      <div>
        <h3 className="font-display text-lg mb-2">Orders</h3>

        <Card className="divide-y divide-border">
          {data.orders.map((o: any, index: number) => (
            <Link key={o.id} to="/admin/orders/$id" params={{ id: o.id }} className="flex items-center justify-between gap-2 p-4 hover:bg-secondary/40">
              <div className="flex min-w-0 gap-2">
                <span className="text-sm font-medium text-muted-foreground">{index + 1}.</span>
                <div className="min-w-0">
                <p className="font-medium">{o.service_name}</p>
                <p className="text-xs font-mono text-muted-foreground">{o.order_code} · {new Date(o.created_at).toLocaleDateString()}</p>
                </div>
              </div>
              <div className="text-right text-sm">
                <p className="font-medium">{formatUsd(Number(o.price))}</p>
                <p className="text-xs text-muted-foreground capitalize">{String(o.status).replaceAll("_", " ")}</p>
              </div>
            </Link>
          ))}
          {data.orders.length === 0 && <p className="p-8 text-center text-sm text-muted-foreground">No orders.</p>}
        </Card>
      </div>

      <div>
        <h3 className="font-display text-lg mb-2">Wallet transactions</h3>
        <Card className="divide-y divide-border">
          {data.transactions.map((t: any) => (
            <div key={t.id} className="flex items-center justify-between p-4">
              <div>
                <p className="font-medium capitalize">{t.type} <span className="text-xs text-muted-foreground">· {t.description ?? "—"}</span></p>
                <p className="text-xs text-muted-foreground">{new Date(t.created_at).toLocaleString()}</p>
              </div>
              <div className="text-right text-sm">
                <p className={"font-medium " + (Number(t.amount) < 0 ? "text-red-600" : "text-green-600")}>
                  {Number(t.amount) < 0 ? "" : "+"}{formatUsd(Number(t.amount))}
                </p>
                {t.balance_after != null && <p className="text-xs text-muted-foreground">Bal {formatUsd(Number(t.balance_after))}</p>}
              </div>
            </div>
          ))}
          {data.transactions.length === 0 && <p className="p-8 text-center text-sm text-muted-foreground">No transactions.</p>}
        </Card>
      </div>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-md border border-border p-3">
      <p className="text-xs uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className="mt-1 font-display text-lg">{value}</p>
    </div>
  );
}
