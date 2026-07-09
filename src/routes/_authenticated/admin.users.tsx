import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { adminListUsers } from "@/lib/admin.functions";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { formatUsd } from "@/lib/pricing";
import { useState } from "react";
import { ChevronRight } from "lucide-react";

export const Route = createFileRoute("/_authenticated/admin/users")({
  component: AdminUsers,
});

function AdminUsers() {
  const list = useServerFn(adminListUsers);
  const { data } = useQuery({ queryKey: ["admin-users"], queryFn: () => list() });
  const [q, setQ] = useState("");
  const filtered = (data ?? []).filter((u: any) => {
    if (!q) return true;
    const s = q.toLowerCase();
    return (u.email ?? "").toLowerCase().includes(s)
      || (u.user_code ?? "").toLowerCase().includes(s)
      || `${u.first_name ?? ""} ${u.last_name ?? ""}`.toLowerCase().includes(s);
  });
  return (
    <div className="space-y-4">
      <Input placeholder="Search users…" value={q} onChange={(e) => setQ(e.target.value)} className="max-w-sm" />
      <Card className="divide-y divide-border">
        {filtered.map((u: any) => (
          <Link key={u.id} to="/admin/users/$id" params={{ id: u.id }}
            className="flex items-center justify-between p-4 hover:bg-secondary/40">
            <div>
              <p className="font-medium">{u.first_name} {u.last_name}</p>
              <p className="text-xs text-muted-foreground">{u.email} · {u.country}</p>
              <p className="text-xs font-mono text-muted-foreground">{u.user_code}</p>
            </div>
            <div className="text-right text-sm flex items-center gap-3">
              <div>
                <p className="font-medium">{formatUsd(Number(u.wallet_balance ?? 0))}</p>
                <p className="text-xs text-muted-foreground">Joined {new Date(u.created_at).toLocaleDateString()}</p>
              </div>
              <ChevronRight className="h-4 w-4 text-muted-foreground" />
            </div>
          </Link>
        ))}
        {filtered.length === 0 && <p className="p-10 text-center text-sm text-muted-foreground">No users.</p>}
      </Card>
    </div>
  );
}
