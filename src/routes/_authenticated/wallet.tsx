import { Plus, Minus } from "lucide-react";
import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { AppShell, useProfile } from "@/components/AppShell";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { formatUsd } from "@/lib/pricing";
import { getTopupOptions, startTopup } from "@/lib/topups.functions";
import { useServerFn } from "@tanstack/react-start";
import { AgreeCheckbox, PolicyLink } from "@/components/PolicyLink";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Logo } from "@/components/Logo";


export const Route = createFileRoute("/_authenticated/wallet")({
  head: () => ({ meta: [{ title: "Wallet · Submit Tasks" }] }),
  component: WalletPage,
});

function WalletPage() {
  const { data: profile } = useProfile();
  const qc = useQueryClient();
  const loadOptions = useServerFn(getTopupOptions);
  const begin = useServerFn(startTopup);
  const [selected, setSelected] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [agreeWallet, setAgreeWallet] = useState(false);

  const { data: topupOptions } = useQuery({ queryKey: ["topup-options"], queryFn: () => loadOptions() });

  const { data: txs } = useQuery({
    queryKey: ["wallet-txs"],
    queryFn: async () => {
      const { data } = await supabase.from("wallet_transactions").select("*").order("created_at", { ascending: false }).limit(100);
      return data ?? [];
    },
  });

  const [payUrl, setPayUrl] = useState<string | null>(null);

  async function handleAdd() {
    if (!selected) { toast.error("Select an amount"); return; }
    if (!agreeWallet) { toast.error("Please agree to the Wallet Terms and Payment Terms"); return; }
    setBusy(true);
    try {
      const res = await begin({ data: { amount: selected } });
      setPayUrl(res.url);
      qc.invalidateQueries();
    } catch (e: any) {
      toast.error(e?.message ?? "Could not start this payment");
    } finally { setBusy(false); }
  }

  const form = (
    <AddFundsForm
      options={topupOptions?.options ?? []}
      selected={selected}
      setSelected={setSelected}
      busy={busy}
      handleAdd={handleAdd}
      agree={agreeWallet}
      setAgree={setAgreeWallet}
    />
  );


  return (
    <AppShell>
      <h1 className="font-display text-3xl sm:text-4xl">Wallet</h1>
      <div className="mt-6 grid min-w-0 gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="min-w-0">
          <Card className="min-w-0 bg-primary p-5 text-primary-foreground sm:p-6">
            <p className="text-xs uppercase tracking-wide opacity-80">Current balance</p>
            <p className="mt-2 break-words font-display text-4xl sm:text-5xl">{formatUsd(Number(profile?.wallet_balance ?? 0))}</p>
          </Card>

          <Card className="mt-6 min-w-0 p-4 sm:p-5 lg:hidden">{form}</Card>

          <h2 className="mt-8 font-display text-2xl">Transaction History</h2>
          <TransactionsList txs={txs ?? []} />

        </div>

        <aside className="hidden min-w-0 lg:block">
          <Card className="min-w-0 p-5">{form}</Card>
        </aside>
      </div>

      <CheckoutDialog
        amount={selected}
        url={payUrl}
        onClose={() => setPayUrl(null)}
      />
    </AppShell>
  );
}

/** Branded Submit Tasks checkout hand-off shown before the secure payment page opens. */
function CheckoutDialog({ amount, url, onClose }: { amount: number | null; url: string | null; onClose: () => void }) {
  return (
    <Dialog open={Boolean(url)} onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent className="max-w-md overflow-hidden p-0">
        <div className="bg-primary px-5 py-4 text-primary-foreground">
          <Logo inverse />
          <p className="mt-3 text-xs uppercase tracking-wide opacity-80">Secure wallet top-up</p>
          <p className="font-display text-3xl">{amount ? formatUsd(amount) : ""}</p>
        </div>
        <div className="space-y-3 px-5 py-4">
          <p className="text-sm text-muted-foreground">
            On the next screen enter your name, address and card details, then pay. Keep this tab open, your Submit Tasks wallet updates here once the payment is confirmed.
          </p>
          <Button
            className="w-full"
            onClick={() => {
              if (url) window.open(url, "_blank", "noopener,noreferrer");
              onClose();
            }}
          >
            Continue to secure payment
          </Button>
          <Button variant="outline" className="w-full" onClick={onClose}>Cancel</Button>
        </div>
        <div className="border-t border-border bg-secondary/50 px-5 py-3 text-center text-[11px] text-muted-foreground">
          Payments for Submit Tasks are processed on an encrypted checkout page.
        </div>
      </DialogContent>
    </Dialog>
  );
}


function AddFundsForm({ options, selected, setSelected, busy, handleAdd, agree, setAgree }: {
  options: { amount: number; available: boolean }[];
  selected: number | null; setSelected: (v: number) => void;
  busy: boolean; handleAdd: () => void;
  agree: boolean; setAgree: (v: boolean) => void;
}) {
  return (
    <>
      <h3 className="font-display text-xl">Add Money</h3>
      <div className="mt-4 space-y-3">
        <div>
          <Label>Choose an amount (USD)</Label>
          <div className="mt-2 -mx-1 flex gap-2 overflow-x-auto px-1 pb-2">
            {options.map(o => (
              <button
                key={o.amount}
                type="button"
                disabled={!o.available}
                onClick={() => setSelected(o.amount)}
                className={`shrink-0 rounded-full border px-4 py-2 text-sm font-medium transition ${
                  selected === o.amount ? "border-accent bg-accent/10 text-foreground" : "border-border hover:bg-secondary"
                } ${o.available ? "" : "cursor-not-allowed opacity-40"}`}
              >
                {formatUsd(o.amount)}
              </button>

            ))}
          </div>
        </div>

        {selected ? (
          <div className="rounded-md border border-border bg-secondary/50 p-3">
            <p className="text-xs uppercase tracking-wide text-muted-foreground">Selected amount</p>
            <p className="font-display text-2xl">{formatUsd(selected)}</p>
          </div>
        ) : null}

        <AgreeCheckbox id="agree-wallet" checked={agree} onChange={setAgree}>
          I understand and agree to the <PolicyLink slug="wallet-terms" label="Wallet Terms & Conditions and Payment Terms" />.
        </AgreeCheckbox>
        <Button className="w-full" onClick={handleAdd} disabled={busy || !agree || !selected}>
          {busy ? "Opening payment…" : `Add Money${selected ? ` ${formatUsd(selected)}` : ""}`}
        </Button>
      </div>
    </>
  );
}

function TransactionsList({ txs }: { txs: any[] }) {
  const [showAll, setShowAll] = useState(false);
  if (!txs || txs.length === 0) {
    return <Card className="mt-3"><div className="p-10 text-center text-sm text-muted-foreground">No transactions yet.</div></Card>;
  }
  const visible = showAll ? txs : txs.slice(0, 3);
  return (
    <>
      <Card className="mt-3 divide-y divide-border">
        {visible.map((t: any) => {
          const amt = Number(t.amount);
          const isCreditClawback = String(t.description ?? "").toLowerCase().includes("wallet credit code");
          const isRefund = t.type === "refund" && !isCreditClawback;
          const isCredit = amt >= 0;
          const label = isRefund
            ? "Refunded amount / Order rejected"
            : t.type === "refund"
              ? "Order cancelled / Wallet credit revoked"
              : isCredit
                ? (t.type === "credit_code" ? "Wallet credit code applied" : "Funds added")
                : t.type === "revision_payment"
                  ? "Revision fee"
                  : t.type === "credit_expired"
                    ? "Funds removed from wallet"
                    : "Order placed";
          const tone = isRefund ? "text-orange-500" : isCredit ? "text-success" : "text-destructive";
          const bg = isRefund ? "bg-orange-500/15 text-orange-500" : isCredit ? "bg-success/15 text-success" : "bg-destructive/15 text-destructive";
          return (
            <div key={t.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 p-4">
              <div className="flex min-w-0 items-start gap-3">
                <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-full ${bg}`}>
                  {isCredit ? <Plus size={18} strokeWidth={3} /> : <Minus size={18} strokeWidth={3} />}
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-medium">{label}</p>
                  <p className="break-all text-xs text-muted-foreground">{t.description ?? ""}</p>
                  <p className="text-[11px] text-muted-foreground">{new Date(t.created_at).toLocaleString()}</p>
                </div>
              </div>
              <div className={`flex shrink-0 items-center gap-1.5 font-semibold ${tone}`}>
                {isCredit ? <Plus size={14} strokeWidth={3} /> : <Minus size={14} strokeWidth={3} />}
                {formatUsd(Math.abs(amt))}
              </div>
            </div>
          );
        })}
      </Card>
      {txs.length > 3 && (
        <div className="mt-2">
          <Button variant="outline" size="sm" onClick={() => setShowAll(v => !v)} className="border-destructive text-destructive hover:bg-destructive/10 hover:text-destructive">
            {showAll ? "Minimize" : `See all (${txs.length})`}
          </Button>
        </div>
      )}
    </>
  );
}
