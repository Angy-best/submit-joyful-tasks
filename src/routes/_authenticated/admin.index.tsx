import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { adminStats } from "@/lib/admin.functions";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatUsd } from "@/lib/pricing";
import { ShoppingBag, Users, Wallet } from "lucide-react";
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
  if (preset === "week") {
    const s = new Date(start); s.setDate(s.getDate() - 6);
    return { from: s.toISOString(), to: end.toISOString() };
  }
  if (preset === "month") {
    const s = new Date(start); s.setDate(s.getDate() - 29);
    return { from: s.toISOString(), to: end.toISOString() };
  }
  if (preset === "custom") {
    return {
      from: from ? new Date(from + "T00:00:00").toISOString() : undefined,
      to: to ? new Date(to + "T23:59:59").toISOString() : undefined,
    };
  }
  return {};
}

function AdminOverview() {
  const stats = useServerFn(adminStats);
  const [preset, setPreset] = useState<Preset>("all");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const range = useMemo(() => rangeFor(preset, from, to), [preset, from, to]);
  const { data } = useQuery({
    queryKey: ["admin-stats", range.from, range.to],
    queryFn: () => stats({ data: range }),
  });

  const totals = [
    { l: "Total wallet deposited", v: formatUsd(data?.deposits ?? 0), i: Wallet },
    { l: "Total users", v: (preset === "all" ? data?.totalUsers : data?.userCount) ?? 0, i: Users },
    { l: "Total orders", v: (preset === "all" ? undefined : data?.orderCount) ?? data?.orderCount ?? 0, i: ShoppingBag },
  ];
  const details = [
    { l: "Today's orders", v: data?.todayCount ?? 0 },
    { l: "In progress", v: data?.inProgress ?? 0 },
    { l: "Completed", v: data?.completed ?? 0 },
    { l: "Pending revisions", v: data?.pendingRev ?? 0 },
    { l: "Revenue (range)", v: formatUsd(data?.revenue ?? 0) },
  ];

  return (
    <div className="space-y-6">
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

      <div className="grid gap-4 md:grid-cols-3">
        {totals.map(({ l, v, i: Icon }) => (
          <Card key={l} className="p-5">
            <div className="flex items-center justify-between">
              <p className="text-xs uppercase tracking-wide text-muted-foreground">{l}</p>
              <Icon className="h-4 w-4 text-muted-foreground" />
            </div>
            <p className="mt-2 font-display text-3xl">{v}</p>
          </Card>
        ))}
      </div>

      <div className="grid gap-4 md:grid-cols-5">
        {details.map(({ l, v }) => (
          <Card key={l} className="p-4">
            <p className="text-xs uppercase tracking-wide text-muted-foreground">{l}</p>
            <p className="mt-1 font-display text-xl">{v}</p>
          </Card>
        ))}
      </div>
    </div>
  );
}
