import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { adminListUsers, adminUserDetail, adminSetUserStatus } from "@/lib/admin.functions";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { formatUsd } from "@/lib/pricing";
import { useMemo, useState } from "react";
import { ChevronDown, ChevronRight, ExternalLink, Lock } from "lucide-react";
import { toast } from "sonner";
import { ShareExportMenu } from "@/components/ShareExportMenu";
import { exportListAsPdf, exportListAsXlsx, type ExportColumn } from "@/lib/export-list";

export const Route = createFileRoute("/_authenticated/admin/users")({
  component: AdminUsers,
});

type UserStatus = "active" | "suspended" | "deactivated" | "deleted";
type StatusFilter = "all" | UserStatus | "ordered" | "no_orders";

function AdminUsers() {
  const list = useServerFn(adminListUsers);
  const { data } = useQuery({ queryKey: ["admin-users"], queryFn: () => list() });
  const [q, setQ] = useState("");
  const [country, setCountry] = useState<string>("all");
  const [status, setStatus] = useState<StatusFilter>("all");
  const [openId, setOpenId] = useState<string | null>(null);

  const countries = useMemo(() => {
    const s = new Set<string>();
    (data ?? []).forEach((u: any) => u.country && s.add(u.country));
    return Array.from(s).sort();
  }, [data]);

  const filtered = (data ?? []).filter((u: any) => {
    if (country !== "all" && u.country !== country) return false;
    if (status === "active" || status === "suspended" || status === "deactivated" || status === "deleted") {
      if ((u.status ?? "active") !== status) return false;
    }
    if (status === "ordered" && (u.order_count ?? 0) === 0) return false;
    if (status === "no_orders" && (u.order_count ?? 0) > 0) return false;
    if (q) {
      const s = q.toLowerCase();
      if (
        !(u.email ?? "").toLowerCase().includes(s) &&
        !(u.user_code ?? "").toLowerCase().includes(s) &&
        !`${u.first_name ?? ""} ${u.last_name ?? ""}`.toLowerCase().includes(s)
      )
        return false;
    }
    return true;
  });

  const userColumns: ExportColumn<any>[] = [
    { key: "user_code", label: "User ID", get: (u) => u.user_code ?? "" },
    { key: "name", label: "Name", get: (u) => `${u.first_name ?? ""} ${u.last_name ?? ""}`.trim() },
    { key: "email", label: "Email", get: (u) => u.email ?? "" },
    { key: "country", label: "Country", get: (u) => u.country ?? "" },
    { key: "status", label: "Status", get: (u) => u.status ?? "active" },
    { key: "wallet_balance", label: "Wallet (USD)", get: (u) => Number(u.wallet_balance ?? 0).toFixed(2) },
    { key: "order_count", label: "Orders", get: (u) => u.order_count ?? 0 },
    { key: "created_at", label: "Joined", get: (u) => u.created_at ? new Date(u.created_at).toLocaleString() : "" },
  ];
  function sharePdf() { exportListAsPdf({ title: "Users", columns: userColumns, rows: filtered, filename: `users-${Date.now()}.pdf` }); }
  function shareXlsx() { exportListAsXlsx({ sheet: "Users", columns: userColumns, rows: filtered, filename: `users-${Date.now()}.xlsx` }); }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <Input
          placeholder="Search name, email, or user ID…"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          className="max-w-sm"
        />
        <Select value={country} onValueChange={setCountry}>
          <SelectTrigger className="w-[180px]"><SelectValue placeholder="Country" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All countries</SelectItem>
            {countries.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}
          </SelectContent>
        </Select>
        <Select value={status} onValueChange={(v) => setStatus(v as StatusFilter)}>
          <SelectTrigger className="w-[200px]"><SelectValue placeholder="Filter" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All users</SelectItem>
            <SelectItem value="active">Active</SelectItem>
            <SelectItem value="suspended">Suspended</SelectItem>
            <SelectItem value="deactivated">Deactivated</SelectItem>
            <SelectItem value="deleted">Deleted</SelectItem>
            <SelectItem value="ordered">Has ordered</SelectItem>
            <SelectItem value="no_orders">No orders</SelectItem>
          </SelectContent>
        </Select>
        <ShareExportMenu onPdf={sharePdf} onXlsx={shareXlsx} />
        <p className="ml-auto text-xs text-muted-foreground">{filtered.length} users</p>
      </div>


      <Card className="divide-y divide-border">
        {filtered.map((u: any) => (
          <UserRow
            key={u.id}
            user={u}
            open={openId === u.id}
            onToggle={() => setOpenId(openId === u.id ? null : u.id)}
          />
        ))}
        {filtered.length === 0 && <p className="p-10 text-center text-sm text-muted-foreground">No users.</p>}
      </Card>
    </div>
  );
}

function UserRow({ user, open, onToggle }: { user: any; open: boolean; onToggle: () => void }) {
  const st = (user.status ?? "active") as UserStatus;
  const rowClass =
    st === "deleted" ? "bg-red-50 dark:bg-red-950/30"
    : st === "deactivated" ? "bg-orange-50 dark:bg-orange-950/20"
    : st === "suspended" ? "bg-amber-900/10 dark:bg-amber-900/20"
    : "";
  const badgeClass =
    st === "deleted" ? "bg-red-600 text-white"
    : st === "suspended" ? "bg-[#7c4a1e] text-white"
    : st === "deactivated" ? "bg-orange-500 text-white"
    : "bg-emerald-100 text-emerald-700";
  return (
    <div className={rowClass}>
      <button
        onClick={onToggle}
        className="flex w-full items-center justify-between p-4 text-left hover:bg-secondary/40"
      >
        <div className="min-w-0">
          <p className="font-medium truncate">{user.first_name} {user.last_name}</p>
          <p className="text-xs text-muted-foreground truncate">{user.email} · {user.country ?? "—"}</p>
          <p className="text-xs font-mono text-muted-foreground">{user.user_code}</p>
        </div>
        <div className="flex items-center gap-3 text-right text-sm">
          <span className={"hidden sm:inline-block rounded-full px-2 py-0.5 text-[10px] font-medium capitalize " + badgeClass}>{st}</span>
          <div>
            <p className="font-medium">{formatUsd(Number(user.wallet_balance ?? 0))}</p>
            <p className="text-xs text-muted-foreground">{user.order_count ?? 0} orders</p>
          </div>
          {open ? <ChevronDown className="h-4 w-4 text-muted-foreground" /> : <ChevronRight className="h-4 w-4 text-muted-foreground" />}
        </div>
      </button>
      {open && <UserDetails userId={user.id} status={st} />}
    </div>
  );
}

function UserDetails({ userId, status }: { userId: string; status: UserStatus }) {
  const qc = useQueryClient();
  const fn = useServerFn(adminUserDetail);
  const setStatus = useServerFn(adminSetUserStatus);
  const [confirmSuspend, setConfirmSuspend] = useState(false);
  const [confirmReactivate, setConfirmReactivate] = useState(false);
  const { data, isLoading } = useQuery({
    queryKey: ["admin-user", userId],
    queryFn: () => fn({ data: { userId } }),
  });

  async function changeStatus(next: "active" | "suspended" | "deleted") {
    try {
      await setStatus({ data: { userId, status: next } });
      toast.success(`User marked ${next}`);
      qc.invalidateQueries({ queryKey: ["admin-users"] });
      qc.invalidateQueries({ queryKey: ["admin-user", userId] });
    } catch (e: any) {
      toast.error(e.message ?? "Failed");
    }
  }

  if (isLoading) return <div className="p-6 text-sm text-muted-foreground">Loading…</div>;
  if (!data?.profile) return <div className="p-6 text-sm">Not found.</div>;

  const frozen = status === "deleted";

  return (
    <div className="relative border-t border-border bg-secondary/20 p-5 space-y-5">
      {frozen && (
        <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center bg-red-500/10 backdrop-blur-[1px]">
          <div className="pointer-events-auto flex items-center gap-2 rounded-md bg-red-600 px-3 py-1.5 text-xs font-medium text-white shadow">
            <Lock className="h-3.5 w-3.5" /> Account deleted — actions disabled
          </div>
        </div>
      )}
      <fieldset disabled={frozen} className={frozen ? "opacity-60 pointer-events-none select-none" : ""}>
      <div className="grid gap-3 sm:grid-cols-3 text-sm">
        <Stat label="Total deposited" value={formatUsd(data.totals.deposits)} />
        <Stat label="Total spent" value={formatUsd(data.totals.spent)} />
        <Stat label="Orders placed" value={String(data.totals.orderCount)} />
      </div>

      <div className="flex flex-wrap items-center gap-2 mt-5">
        <span className="text-xs text-muted-foreground mr-1">Status:</span>
        <Button
          size="sm"
          variant={status === "active" ? "default" : "outline"}
          onClick={() => changeStatus("active")}
        >
          Active
        </Button>
        <Button
          size="sm"
          variant={status === "suspended" ? "default" : "outline"}
          onClick={() => setConfirmSuspend(true)}
        >
          Suspend
        </Button>
        {status === "deactivated" ? (
          <Button size="sm" variant="default" onClick={() => setConfirmReactivate(true)}>
            Reactivate user
          </Button>
        ) : (
          <span
            title="Only the user can deactivate their own account"
            className="inline-flex items-center rounded-md border border-dashed border-border px-2.5 py-1 text-xs text-muted-foreground"
          >
            Deactivated — user-only
          </span>
        )}
        <Link
          to="/admin/users/$id"
          params={{ id: userId }}
          className="ml-auto inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
        >
          Open full page <ExternalLink className="h-3 w-3" />
        </Link>
      </div>

      <AlertDialog open={confirmSuspend} onOpenChange={setConfirmSuspend}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Suspend this user?</AlertDialogTitle>
            <AlertDialogDescription>
              They will be blocked from placing new orders until you set them back to active.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>No, cancel</AlertDialogCancel>
            <AlertDialogAction onClick={() => { setConfirmSuspend(false); changeStatus("suspended"); }}>
              Yes, suspend
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={confirmReactivate} onOpenChange={setConfirmReactivate}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Reactivate this user?</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to reactivate this user? They will regain full access.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>No</AlertDialogCancel>
            <AlertDialogAction onClick={() => { setConfirmReactivate(false); changeStatus("active"); }}>
              Yes, reactivate
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>



      <div>
        <h4 className="text-sm font-medium mb-2">Recent orders</h4>
        <div className="rounded-md border border-border divide-y divide-border">
          {data.orders.slice(0, 6).map((o: any) => (
            <Link
              key={o.id}
              to="/admin/orders/$id"
              params={{ id: o.id }}
              className="flex items-center justify-between p-3 hover:bg-secondary/40"
            >
              <div>
                <p className="text-sm font-medium">{o.service_name}</p>
                <p className="text-xs font-mono text-muted-foreground">{o.order_code} · {new Date(o.created_at).toLocaleDateString()}</p>
              </div>
              <div className="text-right text-xs">
                <p className="font-medium">{formatUsd(Number(o.price))}</p>
                <p className="text-muted-foreground capitalize">{String(o.status).replaceAll("_", " ")}</p>
              </div>
            </Link>
          ))}
          {data.orders.length === 0 && <p className="p-4 text-center text-xs text-muted-foreground">No orders.</p>}
        </div>
      </div>

      <div>
        <h4 className="text-sm font-medium mb-2">Wallet transactions</h4>
        <div className="rounded-md border border-border divide-y divide-border">
          {data.transactions.slice(0, 8).map((t: any) => (
            <div key={t.id} className="flex items-center justify-between p-3">
              <div>
                <p className="text-sm font-medium capitalize">{t.type} <span className="text-xs text-muted-foreground">· {t.description ?? "—"}</span></p>
                <p className="text-xs text-muted-foreground">{new Date(t.created_at).toLocaleString()}</p>
              </div>
              <p className={"text-sm font-medium " + (Number(t.amount) < 0 ? "text-red-600" : "text-green-600")}>
                {Number(t.amount) < 0 ? "" : "+"}{formatUsd(Number(t.amount))}
              </p>
            </div>
          ))}
          {data.transactions.length === 0 && <p className="p-4 text-center text-xs text-muted-foreground">No transactions.</p>}
        </div>
      </div>
      </fieldset>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-md border border-border bg-card p-3">
      <p className="text-xs uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className="mt-1 font-display text-lg">{value}</p>
    </div>
  );
}
