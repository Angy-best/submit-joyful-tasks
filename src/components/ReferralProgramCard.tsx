import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { Copy, Share2 } from "lucide-react";
import { getMyReferral, joinReferral, requestReferralWithdrawal } from "@/lib/referrals.functions";
import { REFERRAL_MIN_DEPOSIT, REFERRAL_MIN_WITHDRAW, REFERRAL_REWARD } from "@/lib/referral-constants";

import { formatUsd } from "@/lib/pricing";

export function ReferralProgramCard() {
  const qc = useQueryClient();
  const load = useServerFn(getMyReferral);
  const join = useServerFn(joinReferral);
  const withdraw = useServerFn(requestReferralWithdrawal);

  const [open, setOpen] = useState(false);
  const [payoutOpen, setPayoutOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({ firstName: "", lastName: "", email: "", paypalEmail: "" });

  const { data } = useQuery({ queryKey: ["my-referral"], queryFn: () => load() });
  const joined = !!data?.joined;
  const rows = data?.rows ?? [];
  const totalEarned = data?.totalEarned ?? 0;
  const link = data?.code ? `${typeof window !== "undefined" ? window.location.origin : ""}/auth?ref=${data.code}` : "";

  async function createLink() {
    setBusy(true);
    try {
      await join();
      await qc.invalidateQueries({ queryKey: ["my-referral"] });
      toast.success("Your referral link is ready");
    } catch (e: any) { toast.error(e?.message ?? "Could not create your link"); }
    finally { setBusy(false); }
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(link);
      toast.success("Link copied");
    } catch { toast.error("Could not copy the link"); }
  }

  async function shareLink() {
    const nav: any = navigator;
    if (nav?.share) {
      try { await nav.share({ title: "Submit Tasks", text: "Get your tasks done on Submit Tasks", url: link }); return; } catch { /* dismissed */ }
    }
    copyLink();
  }

  function openWithdraw() {
    if (totalEarned < REFERRAL_MIN_WITHDRAW) {
      toast.error(`You have ${formatUsd(totalEarned)}. The minimum withdrawal amount is ${formatUsd(REFERRAL_MIN_WITHDRAW)}.`);
      return;
    }
    setPayoutOpen(true);
  }

  async function submitWithdraw(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      await withdraw({ data: form });
      await qc.invalidateQueries({ queryKey: ["my-referral"] });
      setPayoutOpen(false);
      toast.success("Withdrawal request sent");
    } catch (e: any) { toast.error(e?.message ?? "Could not send your request"); }
    finally { setBusy(false); }
  }

  return (
    <Card className="mt-6 p-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="min-w-0">
          <h3 className="font-display text-lg">Referral</h3>
          <p className="mt-1 text-sm text-muted-foreground">Earn ${REFERRAL_REWARD} on each user.</p>
        </div>
        <Button className="bg-red-600 text-white hover:bg-red-700" onClick={() => setOpen(true)}>
          {joined ? "Check status" : "Join"}
        </Button>
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[85vh] max-w-2xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Referral program</DialogTitle>
            <DialogDescription>Invite people to Submit Tasks and get rewarded.</DialogDescription>
          </DialogHeader>

          <ul className="list-disc space-y-1 pl-5 text-sm text-muted-foreground">
            <li>Earn ${REFERRAL_REWARD} on each user that signs up to Submit Tasks and adds a minimum of ${REFERRAL_MIN_DEPOSIT} into their wallet.</li>
            <li>Minimum threshold to cash out is ${REFERRAL_MIN_WITHDRAW}.</li>
            <li>Withdrawal is available only on PayPal.</li>
            <li>Terms and Conditions apply.</li>
          </ul>

          {!joined ? (
            <Button className="mt-2 bg-red-600 text-white hover:bg-red-700" disabled={busy} onClick={createLink}>
              {busy ? "Creating…" : "Create your referral link"}
            </Button>
          ) : (
            <>
              <div className="mt-2 grid gap-2">
                <Label>Your referral link</Label>
                <div className="rounded-md border border-border bg-secondary/40 p-2 text-sm break-all">{link}</div>
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" variant="outline" onClick={shareLink}><Share2 className="mr-1 h-4 w-4" /> Share</Button>
                  <Button size="sm" variant="outline" onClick={copyLink}><Copy className="mr-1 h-4 w-4" /> Copy</Button>
                </div>
              </div>

              <div className="mt-4 overflow-x-auto">
                <table className="w-full min-w-[640px] text-left text-sm">
                  <thead className="text-xs uppercase text-muted-foreground">
                    <tr>
                      <th className="py-2 pr-3">No.</th>
                      <th className="py-2 pr-3">Username</th>
                      <th className="py-2 pr-3">Name</th>
                      <th className="py-2 pr-3">Surname</th>
                      <th className="py-2 pr-3">Created</th>
                      <th className="py-2 pr-3">Deposit</th>
                      <th className="py-2 pr-3">Referral reward</th>
                      <th className="py-2">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.length === 0 && (
                      <tr><td colSpan={8} className="py-4 text-muted-foreground">No referrals yet. Share your link to get started.</td></tr>
                    )}
                    {rows.map((r: any) => (
                      <tr key={r.no} className="border-t border-border">
                        <td className="py-2 pr-3">{r.no}</td>
                        <td className="py-2 pr-3">{r.username}</td>
                        <td className="py-2 pr-3">{r.first_name}</td>
                        <td className="py-2 pr-3">{r.last_name}</td>
                        <td className="py-2 pr-3">{new Date(r.created).toLocaleDateString()}</td>
                        <td className="py-2 pr-3">{r.depositLabel}</td>
                        <td className="py-2 pr-3">{r.reward > 0 ? formatUsd(r.reward) : "-"}</td>
                        <td className="py-2">{r.status}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                <p className="text-sm">Total earned: <span className="font-semibold">{formatUsd(totalEarned)}</span></p>
                <Button className="bg-red-600 text-white hover:bg-red-700" onClick={openWithdraw}>Withdraw</Button>
              </div>

              {data?.payout && (
                <p className="mt-2 text-xs text-muted-foreground">
                  Payment details on file: {data.payout.first_name} {data.payout.last_name}, {data.payout.paypal_email}
                </p>
              )}
            </>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={payoutOpen} onOpenChange={setPayoutOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Withdraw referral rewards</DialogTitle>
            <DialogDescription>We pay referral rewards through PayPal only.</DialogDescription>
          </DialogHeader>
          <form className="grid gap-3" onSubmit={submitWithdraw}>
            <div className="grid gap-1">
              <Label>First name</Label>
              <Input required value={form.firstName} onChange={(e) => setForm({ ...form, firstName: e.target.value })} />
            </div>
            <div className="grid gap-1">
              <Label>Last name</Label>
              <Input required value={form.lastName} onChange={(e) => setForm({ ...form, lastName: e.target.value })} />
            </div>
            <div className="grid gap-1">
              <Label>Email</Label>
              <Input required type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
            </div>
            <div className="grid gap-1">
              <Label>PayPal email address</Label>
              <Input required type="email" value={form.paypalEmail} onChange={(e) => setForm({ ...form, paypalEmail: e.target.value })} />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setPayoutOpen(false)}>Cancel</Button>
              <Button type="submit" disabled={busy} className="bg-red-600 text-white hover:bg-red-700">{busy ? "Sending…" : "Submit"}</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
