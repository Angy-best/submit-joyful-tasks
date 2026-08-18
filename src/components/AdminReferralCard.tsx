import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { adminListReferrers, adminReferralDetail } from "@/lib/referrals.functions";
import { formatUsd } from "@/lib/pricing";
import { ChevronDown, ChevronRight } from "lucide-react";

export function AdminReferralCard() {
  const list = useServerFn(adminListReferrers);
  const [open, setOpen] = useState(false);
  const [openUser, setOpenUser] = useState<string | null>(null);

  const { data: participants } = useQuery({
    queryKey: ["admin-referrers"],
    queryFn: () => list(),
    enabled: open,
  });

  return (
    <Card className="p-5">
      <button type="button" onClick={() => setOpen((o) => !o)} className="flex w-full items-center justify-between gap-3 text-left">
        <div className="min-w-0">
          <h3 className="font-display text-lg">Check referral program</h3>
          <p className="text-sm text-muted-foreground">Everyone who joined the referral program, what they brought in, and what they earned.</p>
        </div>
        {open ? <ChevronDown className="h-4 w-4 shrink-0" /> : <ChevronRight className="h-4 w-4 shrink-0" />}
      </button>

      {open && (
        <div className="mt-4 space-y-2">
          {(participants ?? []).length === 0 && (
            <p className="text-sm text-muted-foreground">No one has joined the referral program yet.</p>
          )}
          {(participants ?? []).map((p: any) => (
            <div key={p.user_id} className="rounded-md border border-border">
              <button
                type="button"
                onClick={() => setOpenUser(openUser === p.user_id ? null : p.user_id)}
                className="flex w-full flex-wrap items-center justify-between gap-2 p-3 text-left hover:bg-secondary/40"
              >
                <span className="min-w-0 break-words font-medium">{p.name} <span className="text-xs text-muted-foreground">{p.user_code}</span></span>
                <span className="text-sm text-muted-foreground">{p.referred_count} referred · {formatUsd(p.total_earned)} earned</span>
              </button>
              {openUser === p.user_id && <ReferrerDetail userId={p.user_id} />}
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}

function ReferrerDetail({ userId }: { userId: string }) {
  const detail = useServerFn(adminReferralDetail);
  const { data } = useQuery({ queryKey: ["admin-referral", userId], queryFn: () => detail({ data: { userId } }) });
  if (!data) return <p className="border-t border-border p-3 text-sm text-muted-foreground">Loading…</p>;

  return (
    <div className="border-t border-border p-3">
      <p className="text-xs text-muted-foreground">Referral code: {data.code}</p>
      <div className="mt-3 overflow-x-auto">
        <table className="w-full min-w-[720px] text-left text-sm">
          <thead className="text-xs uppercase text-muted-foreground">
            <tr>
              <th className="py-2 pr-3">No.</th>
              <th className="py-2 pr-3">Username</th>
              <th className="py-2 pr-3">Name</th>
              <th className="py-2 pr-3">Surname</th>
              <th className="py-2 pr-3">Created</th>
              <th className="py-2 pr-3">Deposited</th>
              <th className="py-2 pr-3">Referral reward</th>
              <th className="py-2">Status</th>
            </tr>
          </thead>
          <tbody>
            {data.rows.map((r: any) => (
              <tr key={r.no} className="border-t border-border">
                <td className="py-2 pr-3">{r.no}</td>
                <td className="py-2 pr-3">{r.username}</td>
                <td className="py-2 pr-3">{r.first_name}</td>
                <td className="py-2 pr-3">{r.last_name}</td>
                <td className="py-2 pr-3">{new Date(r.created).toLocaleDateString()}</td>
                <td className="py-2 pr-3">{formatUsd(r.deposit)}</td>
                <td className="py-2 pr-3">{r.reward > 0 ? formatUsd(r.reward) : "-"}</td>
                <td className="py-2">{r.status}</td>
              </tr>
            ))}
            {data.rows.length === 0 && (
              <tr><td colSpan={8} className="py-3 text-muted-foreground">No referrals yet.</td></tr>
            )}
          </tbody>
        </table>
      </div>
      <p className="mt-3 text-sm">
        Total deposited by referrals: <span className="font-semibold">{formatUsd(data.totalDeposits)}</span> · Total earned:{" "}
        <span className="font-semibold">{formatUsd(data.totalEarned)}</span>
      </p>

      {data.payout ? (
        <div className="mt-3 rounded-md bg-secondary/40 p-3 text-sm">
          <p className="font-medium">Payment information</p>
          <p className="text-muted-foreground">
            {data.payout.first_name} {data.payout.last_name} · {data.payout.email} · PayPal: {data.payout.paypal_email}
          </p>
        </div>
      ) : (
        <p className="mt-3 text-xs text-muted-foreground">No payment information submitted yet.</p>
      )}

      {(data.withdrawals ?? []).length > 0 && (
        <ul className="mt-3 space-y-1 text-sm">
          {(data.withdrawals as any[]).map((w) => (
            <li key={w.id} className="flex flex-wrap justify-between gap-2 rounded border border-border p-2">
              <span>{formatUsd(Number(w.amount))} to {w.paypal_email}</span>
              <span className="text-muted-foreground">{w.status} · {new Date(w.created_at).toLocaleDateString()}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default AdminReferralCard;

export function AdminReferralCardButtonless() {
  return <AdminReferralCard />;
}

export const _unusedButton = Button;
