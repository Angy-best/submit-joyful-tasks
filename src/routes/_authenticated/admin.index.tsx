import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { adminStats } from "@/lib/admin.functions";
import { Card } from "@/components/ui/card";
import { formatUsd } from "@/lib/pricing";
import { ShoppingBag, Clock, CheckCircle2, RefreshCcw, DollarSign, Wallet } from "lucide-react";

export const Route = createFileRoute("/_authenticated/admin/")({
  component: AdminOverview,
});

function AdminOverview() {
  const stats = useServerFn(adminStats);
  const { data } = useQuery({ queryKey: ["admin-stats"], queryFn: () => stats() });
  const items = [
    { l: "Today's Orders", v: data?.todayCount ?? 0, i: ShoppingBag },
    { l: "In Progress", v: data?.inProgress ?? 0, i: Clock },
    { l: "Completed", v: data?.completed ?? 0, i: CheckCircle2 },
    { l: "Pending Revisions", v: data?.pendingRev ?? 0, i: RefreshCcw },
    { l: "Total Revenue", v: formatUsd(data?.revenue ?? 0), i: DollarSign },
    { l: "Wallet Deposits", v: formatUsd(data?.deposits ?? 0), i: Wallet },
  ];
  return (
    <div className="grid gap-4 md:grid-cols-3">
      {items.map(({ l, v, i: Icon }) => (
        <Card key={l} className="p-5">
          <div className="flex items-center justify-between">
            <p className="text-xs uppercase tracking-wide text-muted-foreground">{l}</p>
            <Icon className="h-4 w-4 text-muted-foreground" />
          </div>
          <p className="mt-2 font-display text-3xl">{v}</p>
        </Card>
      ))}
    </div>
  );
}
