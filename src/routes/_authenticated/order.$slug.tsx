import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { AppShell, useProfile } from "@/components/AppShell";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { computePrice, countWords, formatUsd, PRICING_LABEL, QUANTITY_LABEL, addBusinessDays, type PricingModel } from "@/lib/pricing";
import { createOrder } from "@/lib/orders.functions";
import { useServerFn } from "@tanstack/react-start";
import { Clock, Wallet } from "lucide-react";

export const Route = createFileRoute("/_authenticated/order/$slug")({
  head: () => ({ meta: [{ title: "Place an order — Submit Tasks" }] }),
  component: OrderPage,
});

function OrderPage() {
  const { slug } = Route.useParams();
  const navigate = useNavigate();
  const { data: profile } = useProfile();
  const create = useServerFn(createOrder);

  const { data: service, isLoading } = useQuery({
    queryKey: ["service", slug],
    queryFn: async () => {
      const { data, error } = await supabase.from("services").select("*").eq("slug", slug).maybeSingle();
      if (error) throw error;
      return data;
    },
  });

  const [title, setTitle] = useState("");
  const [brief, setBrief] = useState("");
  const [inputText, setInputText] = useState("");
  const [manualQty, setManualQty] = useState<number>(0);
  const [busy, setBusy] = useState(false);

  const model = (service?.pricing_model ?? "per_project") as PricingModel;

  const quantity = useMemo(() => {
    if (model === "per_project") return 1;
    if (model === "per_word") {
      const fromText = countWords(inputText);
      return fromText > 0 ? fromText : Math.max(0, Math.round(manualQty || 0));
    }
    return Math.max(0, manualQty || 0);
  }, [model, inputText, manualQty]);

  const price = service ? computePrice(model, Number(service.unit_price), quantity) : 0;
  const balance = Number(profile?.wallet_balance ?? 0);
  const canAfford = price > 0 && balance >= price;
  const expected = service ? addBusinessDays(new Date(), service.delivery_days) : null;

  async function submit() {
    if (!service) return;
    if (!title.trim()) { toast.error("Task title is required"); return; }
    if (price <= 0) { toast.error(`Enter ${QUANTITY_LABEL[model]}`); return; }
    if (!canAfford) { toast.error("Insufficient wallet balance"); return; }
    setBusy(true);
    try {
      const res = await create({ data: {
        serviceId: service.id, title: title.trim(), brief, inputText,
        quantity: model === "per_project" ? 1 : quantity,
      }});
      toast.success(`Order ${res.orderCode} placed`);
      navigate({ to: "/orders/$id", params: { id: res.orderId } });
    } catch (e: any) {
      toast.error(e?.message ?? "Could not place order");
    } finally { setBusy(false); }
  }

  if (isLoading) return <AppShell><p className="text-muted-foreground">Loading…</p></AppShell>;
  if (!service) return <AppShell><p>Service not found. <Link to="/services" className="underline">Back to services</Link></p></AppShell>;

  return (
    <AppShell>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <p className="text-xs uppercase tracking-wide text-muted-foreground">{service.category}</p>
          <h1 className="font-display text-4xl">{service.name}</h1>
          <p className="mt-2 text-muted-foreground max-w-xl">{service.description}</p>
        </div>
        <div className="text-right text-sm">
          <p className="text-accent font-medium">{formatUsd(Number(service.unit_price))} <span className="text-muted-foreground">{PRICING_LABEL[model]}</span></p>
          <p className="inline-flex items-center gap-1 text-muted-foreground"><Clock className="h-3 w-3" /> {service.delivery_days} day delivery</p>
        </div>
      </div>

      <div className="mt-8 grid gap-6 lg:grid-cols-[1fr_320px]">
        <Card className="p-6 space-y-4">
          <div>
            <Label htmlFor="title">Task title *</Label>
            <Input id="title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. 5-post SEO blog series about coffee brewing" />
          </div>
          <div>
            <Label htmlFor="brief">Brief instructions</Label>
            <Textarea id="brief" rows={5} value={brief} onChange={(e) => setBrief(e.target.value)} placeholder="Tone, audience, goals, references…" />
          </div>

          {model === "per_word" && (
            <>
              <div>
                <Label htmlFor="input-text">Paste text or content notes</Label>
                <Textarea id="input-text" rows={8} value={inputText} onChange={(e) => setInputText(e.target.value)} placeholder="Paste your source text here — words are counted automatically." />
                <p className="mt-1 text-xs text-muted-foreground">Detected: {countWords(inputText).toLocaleString()} words</p>
              </div>
              {countWords(inputText) === 0 && (
                <div>
                  <Label htmlFor="wc">Or enter target word count</Label>
                  <Input id="wc" type="number" min={0} value={manualQty || ""} onChange={(e) => setManualQty(Number(e.target.value))} />
                </div>
              )}
            </>
          )}

          {["per_minute","per_slide","per_page","per_email","per_design"].includes(model) && (
            <div>
              <Label htmlFor="qty">Number of {QUANTITY_LABEL[model]}</Label>
              <Input id="qty" type="number" min={0} step={model === "per_minute" ? 0.1 : 1} value={manualQty || ""} onChange={(e) => setManualQty(Number(e.target.value))} />
              <p className="mt-1 text-xs text-muted-foreground">
                {model === "per_minute" ? "Rounded up to the nearest full minute." :
                 model === "per_slide" ? "Enter the total number of slides." :
                 model === "per_page" ? "Enter the total page count." :
                 model === "per_email" ? "Enter the number of emails." :
                 "Enter the number of designs."}
              </p>
            </div>
          )}

          {model === "per_project" && (
            <p className="rounded-md border border-border bg-secondary/60 p-4 text-sm">
              This is a fixed project fee — no quantity required.
            </p>
          )}
        </Card>

        <aside className="space-y-3">
          <Card className="p-5 space-y-3">
            <h3 className="font-display text-xl">Order Summary</h3>
            <Row k="Service" v={service.name} />
            <Row k="Pricing" v={`${formatUsd(Number(service.unit_price))} ${PRICING_LABEL[model]}`} />
            {model !== "per_project" && <Row k={`${QUANTITY_LABEL[model]}`.replace(/^./, c => c.toUpperCase())} v={quantity.toLocaleString()} />}
            <div className="border-t border-border pt-3">
              <Row k="Subtotal" v={formatUsd(price)} />
              <Row k="Tax" v={formatUsd(0)} />
              <div className="flex justify-between pt-2 text-lg font-display"><span>Total</span><span>{formatUsd(price)}</span></div>
            </div>
            <div className="text-xs text-muted-foreground">
              Delivery: {service.delivery_days} days · Expected {expected?.toLocaleDateString()}
            </div>
          </Card>
          <Card className={`p-4 text-sm flex items-center justify-between ${canAfford ? "" : "border-destructive/60"}`}>
            <div className="flex items-center gap-2"><Wallet className="h-4 w-4" /> Wallet</div>
            <div className={canAfford ? "" : "text-destructive font-medium"}>{formatUsd(balance)}</div>
          </Card>
          {!canAfford && price > 0 && (
            <Link to="/wallet"><Button variant="outline" className="w-full">Add funds</Button></Link>
          )}
          <Button className="w-full" onClick={submit} disabled={busy || price <= 0 || !canAfford}>
            {busy ? "Placing order…" : `Pay ${formatUsd(price)} & submit`}
          </Button>
          <p className="text-center text-xs text-muted-foreground">Wallet is charged when you submit. No unpaid orders are created.</p>
        </aside>
      </div>
    </AppShell>
  );
}

function Row({ k, v }: { k: string; v: React.ReactNode }) {
  return <div className="flex justify-between text-sm"><span className="text-muted-foreground">{k}</span><span>{v}</span></div>;
}
