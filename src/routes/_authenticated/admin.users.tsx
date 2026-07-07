import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { adminListUsers } from "@/lib/admin.functions";
import { Card } from "@/components/ui/card";
import { formatUsd } from "@/lib/pricing";

export const Route = createFileRoute("/_authenticated/admin/users")({
  component: AdminUsers,
});
function AdminUsers() {
  const list = useServerFn(adminListUsers);
  const { data } = useQuery({ queryKey: ["admin-users"], queryFn: () => list() });
  return (
    <Card className="divide-y divide-border">
      {(data ?? []).map((u: any) => (
        <div key={u.id} className="flex items-center justify-between p-4">
          <div>
            <p className="font-medium">{u.first_name} {u.last_name}</p>
            <p className="text-xs text-muted-foreground">{u.email} · {u.country}</p>
            <p className="text-xs font-mono text-muted-foreground">{u.user_code}</p>
          </div>
          <div className="text-right text-sm">
            <p className="font-medium">{formatUsd(Number(u.wallet_balance ?? 0))}</p>
            <p className="text-xs text-muted-foreground">Joined {new Date(u.created_at).toLocaleDateString()}</p>
          </div>
        </div>
      ))}
      {(!data || data.length === 0) && <p className="p-10 text-center text-sm text-muted-foreground">No users.</p>}
    </Card>
  );
}
