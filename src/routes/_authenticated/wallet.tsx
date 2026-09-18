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
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { formatUsd } from "@/lib/pricing";
import { getTopupOptions, startTopup, verifyTopup } from "@/lib/topups.functions";
import { useServerFn } from "@tanstack/react-start";
import { AgreeCheckbox, PolicyLink } from "@/components/PolicyLink";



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
  const [customAmount, setCustomAmount] = useState("");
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

  // Orders cancelled because a wallet credit was revoked were never paid for
  // with the user's own money, so their payment line is hidden below.
  const { data: cancelledOrderIds } = useQuery({
    queryKey: ["wallet-cancelled-orders"],
    queryFn: async () => {
      const { data } = await supabase.from("orders").select("id").eq("status", "cancelled");
      return (data ?? []).map((o: any) => o.id as string);
    },
  });

  const visibleTxs = (() => {
    const list = txs ?? [];
    const cancelled = new Set(cancelledOrderIds ?? []);
    const refundedOrders = new Set(
      list.filter((t: any) => t.type === "refund" && Number(t.amount) > 0 && t.order_id).map((t: any) => t.order_id),
    );
    return list.filter((t: any) => {
      if (!t.order_id) return true;
      if (Number(t.amount) >= 0) return true;
      if (t.type !== "payment") return true;
      return !(cancelled.has(t.order_id) && !refundedOrders.has(t.order_id));
    });
  })();


  const confirm = useServerFn(verifyTopup);

  async function handleAdd() {
    if (!selected) { toast.error("Select an amount"); return; }
    const min = Number(topupOptions?.min ?? 5);
    const max = Number(topupOptions?.max ?? 7000);
    if (selected < min || selected > max) { toast.error(`Enter an amount between ${formatUsd(min)} and ${formatUsd(max)}`); return; }
    if (!agreeWallet) { toast.error("Please agree to the Wallet Terms and Payment Terms"); return; }
    setBusy(true);
    try {
      const res = await begin({ data: { amount: selected } });
      await loadFlutterwaveInline();
      const checkout = (window as any).FlutterwaveCheckout;
      if (typeof checkout !== "function") throw new Error("Payment window could not load. Please try again.");

      checkout({
        public_key: res.publicKey,
        tx_ref: res.funding_id,
        amount: res.amount,
        currency: res.currency,
        payment_options: "card,banktransfer,ussd",
        customer: res.customer,
        meta: res.meta,
        callback: async (payload: any) => {
          try { (window as any).FlutterwaveCheckout?.close?.(); } catch { /* ignore */ }
          try { payload?.close?.(); } catch { /* ignore */ }
          setBusy(true);
          try {
            const out = await confirm({ data: { funding_id: res.funding_id } });
            if (out.status === "credited") toast.success("Wallet funded successfully");
            else if (out.status === "review") toast.message("Payment received, our team is reviewing it.");
            else toast.message("This payment was already recorded.");
          } catch (e: any) {
            toast.error(e?.message ?? "We could not confirm this payment yet.");
          } finally {
            setBusy(false);
            qc.invalidateQueries();
          }
        },
        onclose: () => setBusy(false),
      });
    } catch (e: any) {
      toast.error(e?.message ?? "Could not start this payment");
    } finally { setBusy(false); }
  }

  const form = (
    <AddFundsForm
      testMode={Boolean(topupOptions?.testMode)}
      options={topupOptions?.options ?? []}
      min={Number(topupOptions?.min ?? 5)}
      max={Number(topupOptions?.max ?? 7000)}
      selected={selected}
      setSelected={(value) => { setSelected(value); setCustomAmount(""); }}
      customAmount={customAmount}
      setCustomAmount={(value) => {
        setCustomAmount(value);
        const amount = Number(value);
        setSelected(Number.isFinite(amount) && amount > 0 ? amount : null);
      }}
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
            {profile?.user_code && (
              <p className="mt-1 break-all text-xs text-primary-foreground/60">Wallet ID: {profile.user_code}</p>
            )}
          </Card>

          <Card className="mt-6 min-w-0 p-4 sm:p-5 lg:hidden">{form}</Card>

          <h2 className="mt-8 font-display text-2xl">Transaction History</h2>
          <TransactionsList txs={visibleTxs} />

        </div>

        <aside className="hidden min-w-0 lg:block">
          <Card className="min-w-0 p-5">{form}</Card>
        </aside>
      </div>
    </AppShell>
  );
}

/** Load the Flutterwave inline checkout script once, on demand. */
function loadFlutterwaveInline(): Promise<void> {
  return new Promise((resolve, reject) => {
    if (typeof window === "undefined") return reject(new Error("Unavailable"));
    if ((window as any).FlutterwaveCheckout) return resolve();
    const existing = document.querySelector<HTMLScriptElement>('script[data-flw-inline="1"]');
    if (existing) {
      existing.addEventListener("load", () => resolve());
      existing.addEventListener("error", () => reject(new Error("Payment window could not load.")));
      return;
    }
    const s = document.createElement("script");
    s.src = "https://checkout.flutterwave.com/v3.js";
    s.async = true;
    s.dataset["flwInline"] = "1";
    s.onload = () => resolve();
    s.onerror = () => reject(new Error("Payment window could not load."));
    document.body.appendChild(s);
  });
}



function AddFundsForm({ options, min, max, testMode, selected, setSelected, customAmount, setCustomAmount, busy, handleAdd, agree, setAgree }: {
  options: { amount: number; available: boolean }[];
  min: number; max: number;
  testMode?: boolean;
  selected: number | null; setSelected: (v: number) => void;
  customAmount: string; setCustomAmount: (v: string) => void;
  busy: boolean; handleAdd: () => void;
  agree: boolean; setAgree: (v: boolean) => void;
}) {
  const amountValid = selected !== null && selected >= min && selected <= max;
  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="font-display text-xl">Add Money</h3>
        {testMode ? (
          <span className="rounded-full border border-accent/40 bg-accent/10 px-2 py-0.5 text-[11px] font-medium text-accent">
            Test mode
          </span>
        ) : null}
      </div>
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

        <div>
          <Label htmlFor="custom-wallet-amount">Or enter an amount (USD)</Label>
          <Input
            id="custom-wallet-amount"
            type="number"
            inputMode="decimal"
            min={min}
            max={max}
            step="0.01"
            value={customAmount}
            onChange={(event) => setCustomAmount(event.target.value)}
            placeholder={`${formatUsd(min)} to ${formatUsd(max)}`}
            className="mt-2"
          />
          <p className="mt-1 text-xs text-muted-foreground">Minimum {formatUsd(min)}, maximum {formatUsd(max)}.</p>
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
        <Button className="w-full" onClick={handleAdd} disabled={busy || !agree || !amountValid}>
          {busy ? "Opening payment…" : `Add Money${selected ? ` ${formatUsd(selected)}` : ""}`}
        </Button>
      </div>
    </>
  );
}

function TxDetailDialog({ tx, label, onClose }: { tx: any | null; label: string; onClose: () => void }) {
  const { data: order } = useQuery({
    queryKey: ["wallet-tx-order", tx?.order_id],
    enabled: !!tx?.order_id,
    queryFn: async () => {
      const { data } = await supabase
        .from("orders")
        .select("order_code, service_name, title, status")
        .eq("id", tx.order_id)
        .maybeSingle();
      return data;
    },
  });
  if (!tx) return null;
  const amt = Number(tx.amount);
  const after = tx.balance_after != null ? Number(tx.balance_after) : null;
  // A revoked credit can be recovered partly from the wallet and partly from
  // cancelled orders, so the wallet movement is not the full amount shown.
  const before = after != null && tx.type !== "credit_expired" ? after - amt : null;
  const isRefund = tx.type === "refund" && amt > 0;

  const when = new Date(tx.created_at);
  return (
    <Dialog open={!!tx} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{label}</DialogTitle>
        </DialogHeader>
        <div className="space-y-2 text-sm">
          <DRow k="Amount" v={`${amt < 0 ? "-" : "+"}${formatUsd(Math.abs(amt))}`} />
          {isRefund && <DRow k="Amount refunded" v={formatUsd(Math.abs(amt))} />}
          <DRow k="Status" v="Completed" />
          <DRow k="Date" v={when.toLocaleDateString(undefined, { year: "numeric", month: "long", day: "numeric" })} />
          <DRow k="Time" v={when.toLocaleTimeString()} />
          {order?.order_code && <DRow k="Order ID" v={order.order_code} />}
          {order && <DRow k="Service" v={(order as any).title || order.service_name} />}
          {tx.description && <DRow k="Details" v={tx.description} />}
          {before != null && <DRow k="Balance before" v={formatUsd(before)} />}
          {after != null && <DRow k="Balance after" v={formatUsd(after)} />}
        </div>
      </DialogContent>
    </Dialog>
  );
}

function DRow({ k, v }: { k: string; v: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[auto_minmax(0,1fr)] gap-3">
      <span className="text-muted-foreground">{k}</span>
      <span className="min-w-0 break-words text-right font-medium">{v}</span>
    </div>
  );
}

function TransactionsList({ txs }: { txs: any[] }) {
  const [showAll, setShowAll] = useState(false);
  const [openTx, setOpenTx] = useState<any | null>(null);
  const [openLabel, setOpenLabel] = useState("");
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
            <button
              key={t.id}
              type="button"
              onClick={() => { setOpenTx(t); setOpenLabel(label); }}
              className="grid w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-3 p-4 text-left transition hover:bg-secondary/50"
            >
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
            </button>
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
      <TxDetailDialog tx={openTx} label={openLabel} onClose={() => setOpenTx(null)} />
    </>
  );
}
