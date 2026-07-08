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
  const [amount, setAmount] = useState<number>(50);
  const [method, setMethod] = useState<string>("PayPal");
  const [busy, setBusy] = useState(false);

  const { data: txs } = useQuery({
    queryKey: ["wallet-txs"],
    queryFn: async () => {
      const { data } = await supabase.from("wallet_transactions").select("*").order("created_at", { ascending: false }).limit(100);
      return data ?? [];
    },
  });

  async function handleAdd() {
    if (amount <= 0) return;
    setBusy(true);
    try {
      await add({ data: { amount, method } });
      toast.success(`Added ${formatUsd(amount)} via ${method}`);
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

          <h2 className="mt-8 font-display text-2xl">Transaction History</h2>
          <Card className="mt-3 divide-y divide-border">
            {(txs ?? []).map(t => {
              const amt = Number(t.amount);
              const isCredit = amt >= 0;
              const label = isCredit
                ? "Funds added"
                : t.type === "revision_payment" ? "Revision fee" : "Order placed";
              return (
                <div key={t.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 p-4">
                  <div className="flex min-w-0 items-start gap-3">
                    <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-full ${isCredit ? "bg-success/15 text-success" : "bg-destructive/15 text-destructive"}`}>
                      {isCredit ? <Plus size={18} strokeWidth={3} /> : <Minus size={18} strokeWidth={3} />}
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-medium">{label}</p>
                      <p className="truncate text-xs text-muted-foreground">{t.description ?? ""}</p>
                      <p className="text-[11px] text-muted-foreground">{new Date(t.created_at).toLocaleString()}</p>
                    </div>
                  </div>
                  <div className={`flex shrink-0 items-center gap-1.5 font-semibold ${isCredit ? "text-success" : "text-destructive"}`}>
                    {isCredit ? <Plus size={14} strokeWidth={3} /> : <Minus size={14} strokeWidth={3} />}
                    {formatUsd(Math.abs(amt))}
                  </div>
                </div>
              );
            })}
            {(!txs || txs.length === 0) && <div className="p-10 text-center text-sm text-muted-foreground">No transactions yet.</div>}
          </Card>
        </div>

        <aside>
          <Card className="p-5">
            <h3 className="font-display text-xl">Add Funds</h3>
            <div className="mt-4 space-y-3">
              <div>
                <Label htmlFor="amt">Amount (USD)</Label>
                <Input id="amt" type="number" min={1} value={amount} onChange={(e) => setAmount(Number(e.target.value))} />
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
                <p className="mt-2 text-xs text-muted-foreground">Each provider is modular. Configure merchant credentials to enable real payments.</p>
              </div>
              <Button className="w-full" onClick={handleAdd} disabled={busy || amount <= 0}>
                {busy ? "Processing…" : `Add ${formatUsd(amount)}`}
              </Button>
            </div>
          </Card>
        </aside>
      </div>
    </AppShell>
  );
}
