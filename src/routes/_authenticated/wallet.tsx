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
            <AddFundsForm amount={amount} setAmount={setAmount} method={method} setMethod={setMethod} busy={busy} handleAdd={handleAdd} />
          </Card>

          <h2 className="mt-8 font-display text-2xl">Transaction History</h2>
          <TransactionsList txs={txs ?? []} />

        </div>

        <aside className="hidden lg:block">
          <Card className="p-5">
            <AddFundsForm amount={amount} setAmount={setAmount} method={method} setMethod={setMethod} busy={busy} handleAdd={handleAdd} />
          </Card>
        </aside>
      </div>
    </AppShell>
  );
}

function AddFundsForm({ amount, setAmount, method, setMethod, busy, handleAdd }: {
  amount: string; setAmount: (v: string) => void;
  method: string; setMethod: (v: string) => void;
  busy: boolean; handleAdd: () => void;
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
        <Button className="w-full" onClick={handleAdd} disabled={busy || !Number(amount) || Number(amount) <= 0}>
          {busy ? "Processing…" : `Add ${Number(amount) > 0 ? formatUsd(Number(amount)) : "Funds"}`}
        </Button>
      </div>
    </>
  );
}
