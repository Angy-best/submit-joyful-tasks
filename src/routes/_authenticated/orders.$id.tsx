import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { AppShell } from "@/components/AppShell";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { formatUsd, formatLongDate, PRICING_LABEL, type PricingModel } from "@/lib/pricing";
import { useServerFn } from "@tanstack/react-start";
import { requestRevision, sendMessage } from "@/lib/orders.functions";
import { signOrderDeliverable } from "@/lib/admin.functions";
import { ArrowLeft, RefreshCcw, Download, File as FileIcon } from "lucide-react";

export const Route = createFileRoute("/_authenticated/orders/$id")({
  head: () => ({ meta: [{ title: "Order · Submit Tasks" }] }),
  component: OrderDetail,
});

function OrderDetail() {
  const { id } = Route.useParams();
  const qc = useQueryClient();
  const revise = useServerFn(requestRevision);
  const send = useServerFn(sendMessage);
  const signDeliverable = useServerFn(signOrderDeliverable);
  const [revisionOpen, setRevisionOpen] = useState(false);
  const [notes, setNotes] = useState("");
  const [msg, setMsg] = useState("");

  const { data: order } = useQuery({
    queryKey: ["order", id],
    queryFn: async () => {
      const { data } = await supabase.from("orders").select("*").eq("id", id).maybeSingle();
      return data;
    },
  });
  const { data: messages } = useQuery({
    queryKey: ["order-messages", id],
    queryFn: async () => {
      const { data } = await supabase.from("messages").select("*").eq("order_id", id).order("created_at");
      return data ?? [];
    },
  });

  async function submitRevision() {
    try { await revise({ data: { orderId: id, notes } }); toast.success("Revision requested"); setRevisionOpen(false); setNotes(""); qc.invalidateQueries(); }
    catch (e: any) { toast.error(e?.message ?? "Could not request revision"); }
  }
  async function submitMessage() {
    if (!msg.trim()) return;
    try { await send({ data: { orderId: id, body: msg.trim() } }); setMsg(""); qc.invalidateQueries({ queryKey: ["order-messages", id] }); }
    catch (e: any) { toast.error(e?.message ?? "Could not send"); }
  }
  async function downloadDeliverable(path: string) {
    try {
      const { url } = await signDeliverable({ data: { orderId: id, path } });
      const a = document.createElement("a"); a.href = url; a.click();
    } catch (e: any) { toast.error(e?.message ?? "Failed"); }
  }

  if (!order) return <AppShell><p>Loading…</p></AppShell>;
  const model = order.pricing_model as PricingModel;
  const deliverables: any[] = Array.isArray((order as any).completed_files) ? (order as any).completed_files : [];

  return (
    <AppShell>
      <button onClick={() => window.history.length > 1 ? window.history.back() : (window.location.href = "/orders")} className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="h-3 w-3" /> Back</button>
      <div className="mt-3 flex flex-wrap items-baseline justify-between gap-3">
        <div>
          <p className="text-xs uppercase tracking-wide text-muted-foreground">{order.category}</p>
          <h1 className="font-display text-4xl">{order.service_name}</h1>
          <p className="text-sm text-muted-foreground font-mono">{order.order_code}</p>
        </div>
        <span className="rounded-full bg-secondary px-3 py-1 text-xs capitalize">{order.status.replaceAll("_", " ")}</span>
      </div>

      <div className="mt-8 grid gap-6 lg:grid-cols-[1fr_320px]">
        <div className="space-y-4">
          <Card className="p-5">
            <h2 className="font-display text-xl">{order.title}</h2>
            {order.brief && <p className="mt-2 whitespace-pre-line text-sm text-muted-foreground">{order.brief}</p>}
            {order.input_text && (
              <div className="mt-4">
                <p className="text-xs uppercase tracking-wide text-muted-foreground">Input text</p>
                <p className="mt-1 whitespace-pre-line text-sm max-h-60 overflow-auto rounded-md border border-border bg-secondary/50 p-3">{order.input_text}</p>
              </div>
            )}
          </Card>

          {deliverables.length > 0 && (
            <Card className="p-5">
              <h3 className="font-display text-lg">Delivered files</h3>
              <p className="text-sm text-muted-foreground">Files submitted by the team for this task.</p>
              <ul className="mt-3 space-y-2">
                {deliverables.map((f, i) => (
                  <li key={i} className="flex items-center justify-between gap-3 rounded-md border border-border p-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <FileIcon className="h-4 w-4 shrink-0 text-muted-foreground" />
                      <div className="min-w-0">
                        <p className="truncate text-sm">{f.name}</p>
                        <p className="text-xs text-muted-foreground">{f.mime ?? "file"}{f.size ? ` · ${(f.size / 1024).toFixed(0)} KB` : ""}</p>
                      </div>
                    </div>
                    <Button size="sm" variant="outline" onClick={() => downloadDeliverable(f.path)}>
                      <Download className="h-4 w-4 mr-1" /> Download
                    </Button>
                  </li>
                ))}
              </ul>
            </Card>
          )}

          <Card className="p-5">
            <h3 className="font-display text-lg">Message</h3>
            <div className="mt-3 space-y-2 max-h-80 overflow-auto">
              {(messages ?? []).map(m => (
                <div key={m.id} className={`rounded-md p-3 text-sm ${m.is_admin ? "bg-primary/5 border border-primary/20" : "bg-secondary"}`}>
                  <p className="text-xs text-muted-foreground mb-1">{m.is_admin ? "Admin" : "You"} · {new Date(m.created_at).toLocaleString()}</p>
                  <p className="whitespace-pre-line">{m.body}</p>
                </div>
              ))}
              {(!messages || messages.length === 0) && <p className="text-sm text-muted-foreground">No messages yet.</p>}
            </div>
            <div className="mt-3 flex gap-2">
              <Input placeholder="Add a note about this task…" value={msg} onChange={(e) => setMsg(e.target.value)} onKeyDown={(e) => e.key === "Enter" && submitMessage()} />
              <Button onClick={submitMessage}>Send</Button>
            </div>
          </Card>

          {(() => {
            const used = order.revision_count ?? 0;
            const MAX = 3;
            const FREE = 1;
            const nextIsFree = used < FREE;
            const canRequest = order.status === "completed" && used < MAX;
            if (!canRequest && used >= MAX) {
              return <p className="text-sm text-muted-foreground">You have used all {MAX} allowed revisions on this order.</p>;
            }
            if (!canRequest) return null;
            const fee = nextIsFree ? 0 : 5;
            return (
              <Card className="p-5">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="font-display text-lg">Request Revision</h3>
                    <p className="text-sm text-muted-foreground">
                      {nextIsFree
                        ? `First revision is free · ${MAX - used - 1} paid revisions after this ($5 each)`
                        : `Revision fee $5 · ${MAX - used - 1} paid revision${MAX - used - 1 === 1 ? "" : "s"} left after this`}
                    </p>
                  </div>
                  <Button variant="outline" onClick={() => setRevisionOpen(!revisionOpen)}><RefreshCcw className="mr-1 h-4 w-4" /> Request</Button>
                </div>
                {revisionOpen && (
                  <div className="mt-4">
                    <Textarea rows={4} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Describe what needs to change (min 10 chars)…" />
                    <Button className="mt-2" onClick={submitRevision} disabled={notes.trim().length < 10}>
                      {fee > 0 ? `Pay $${fee} & submit revision` : "Submit free revision"}
                    </Button>
                  </div>
                )}
              </Card>
            );
          })()}
        </div>

        <aside className="space-y-3">
          <Card className="p-5 space-y-2 text-sm">
            <Row k="Price" v={formatUsd(Number(order.price))} />
            <Row k="Pricing" v={`${formatUsd(Number(order.unit_price))} ${PRICING_LABEL[model]}`} />
            {model !== "per_project" && <Row k="Quantity" v={Number(order.quantity).toLocaleString()} />}
            <Row k="Delivery" v={`${order.delivery_days} days`} />
            <Row k="Expected" v={formatLongDate(new Date(order.expected_delivery))} />
            <Row k="Placed" v={new Date(order.created_at).toLocaleString()} />
            <Row k="Revisions used" v={`${order.revision_count ?? 0} / 3`} />
          </Card>
        </aside>
      </div>
    </AppShell>
  );
}

function Row({ k, v }: { k: string; v: React.ReactNode }) {
  return <div className="flex justify-between"><span className="text-muted-foreground">{k}</span><span>{v}</span></div>;
}
