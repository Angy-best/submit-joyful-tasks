import { Plus, Minus } from "lucide-react";
import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { AppShell, useProfile } from "@/components/AppShell";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatUsd } from "@/lib/pricing";
import { addFunds } from "@/lib/orders.functions";
import { useServerFn } from "@tanstack/react-start";
import { AgreeCheckbox, PolicyLink } from "@/components/PolicyLink";

export const Route = createFileRoute("/_authenticated/wallet")({
  head: () => ({ meta: [{ title: "Wallet · Submit Tasks" }] }),
  component: WalletPage,
});

const METHODS = ["PayPal", "Stripe", "Paystack", "Flutterwave", "Moniepoint", "Bank Transfer"];

function WalletPage() {
  const { data: profile } = useProfile();
  const qc = useQueryClient();
  const add = useServerFn(addFunds);
  const [amount, setAmount] = useState<string>("");
  const [method, setMethod] = useState<string>("PayPal");
  const [busy, setBusy] = useState(false);
  const [agreeWallet, setAgreeWallet] = useState(false);

  const { data: txs } = useQuery({
    queryKey: ["wallet-txs"],
    queryFn: async () => {
      const { data } = await supabase.from("wallet_transactions").select("*").order("created_at", { ascending: false }).limit(100);
      return data ?? [];
    },
  });

  const MIN_ADD = 5;
  const MAX_ADD = 7000;

  async function handleAdd() {
    const amt = Number(amount);
    if (!Number.isFinite(amt) || amt <= 0) { toast.error("Enter an amount"); return; }
    if (amt < MIN_ADD) { toast.error(`Minimum amount to add is ${formatUsd(MIN_ADD)}`); return; }
    if (amt > MAX_ADD) { toast.error(`Maximum amount to add is ${formatUsd(MAX_ADD)}`); return; }
    if (!agreeWallet) { toast.error("Please agree to the Wallet Terms and Payment Terms"); return; }
    // clamp to 2 decimal places
    const rounded = Math.round(amt * 100) / 100;
    setBusy(true);
    try {
      await add({ data: { amount: rounded, method } });
      toast.success(`Added ${formatUsd(rounded)} via ${method}`);
      setAmount("");
      qc.invalidateQueries();
    } catch (e: any) { toast.error(e?.message ?? "Payment failed"); }
    finally { setBusy(false); }
  }

  return (
    <AppShell>
      <h1 className="font-display text-4xl">Wallet</h1>
      <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_360px]">
        <div>
          <Card className="bg-primary text-primary-foreground p-6">
            <p className="text-xs uppercase tracking-wide opacity-80">Current balance</p>
            <p className="mt-2 font-display text-5xl">{formatUsd(Number(profile?.wallet_balance ?? 0))}</p>
          </Card>

          <Card className="mt-6 p-5 lg:hidden">
            <AddFundsForm amount={amount} setAmount={setAmount} method={method} setMethod={setMethod} busy={busy} handleAdd={handleAdd} agree={agreeWallet} setAgree={setAgreeWallet} />
          </Card>

          <h2 className="mt-8 font-display text-2xl">Transaction History</h2>
          <TransactionsList txs={txs ?? []} />

        </div>

        <aside className="hidden lg:block">
          <Card className="p-5">
            <AddFundsForm amount={amount} setAmount={setAmount} method={method} setMethod={setMethod} busy={busy} handleAdd={handleAdd} agree={agreeWallet} setAgree={setAgreeWallet} />
          </Card>
        </aside>
      </div>
    </AppShell>
  );
}

function AddFundsForm({ amount, setAmount, method, setMethod, busy, handleAdd, agree, setAgree }: {
  amount: string; setAmount: (v: string) => void;
  method: string; setMethod: (v: string) => void;
  busy: boolean; handleAdd: () => void;
  agree: boolean; setAgree: (v: boolean) => void;
}) {
  return (
    <>
      <h3 className="font-display text-xl">Add Funds</h3>
      <div className="mt-4 space-y-3">
        <div>
          <Label htmlFor="amt">Amount (USD)</Label>
          <Input
            id="amt"
            type="number"
            inputMode="decimal"
            step="0.01"
            min={5}
            max={7000}
            placeholder="e.g. 100.50"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
          />
        </div>
        <div>
          <Label>Payment method</Label>
          <div className="mt-1 grid grid-cols-2 gap-2">
            {METHODS.map(m => (
              <button key={m} type="button" onClick={() => setMethod(m)}
                className={`rounded-md border px-3 py-2 text-sm ${method === m ? "border-accent bg-accent/10" : "border-border hover:bg-secondary"}`}>
                {m}
              </button>
            ))}
          </div>
        </div>
        <AgreeCheckbox id={`agree-wallet-${method}`} checked={agree} onChange={setAgree}>
          I understand and agree to the <PolicyLink slug="wallet-terms" label="Wallet Terms & Conditions and Payment Terms" />.
        </AgreeCheckbox>
        <Button className="w-full" onClick={handleAdd} disabled={busy || !agree || !Number(amount) || Number(amount) <= 0}>
          {busy ? "Processing…" : `Add ${Number(amount) > 0 ? formatUsd(Number(amount)) : "Funds"}`}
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
