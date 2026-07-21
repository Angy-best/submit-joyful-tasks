import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { AppShell } from "@/components/AppShell";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { useServerFn } from "@tanstack/react-start";
import { listInbox, markInboxRead, signInboxAttachment } from "@/lib/messages.functions";
import { useEffect, useMemo, useState } from "react";
import { Download, File as FileIcon, ChevronDown, ChevronRight, MessageSquare } from "lucide-react";
import { toast } from "sonner";
import { generateReceiptPdf } from "@/lib/receipt";

export const Route = createFileRoute("/_authenticated/messages")({
  head: () => ({ meta: [{ title: "Messages · Submit Tasks" }] }),
  component: MessagesPage,
});

function MessagesPage() {
  const qc = useQueryClient();
  const fetchInbox = useServerFn(listInbox);
  const markRead = useServerFn(markInboxRead);
  const sign = useServerFn(signInboxAttachment);
  const [openId, setOpenId] = useState<string | null>(null);

  const { data: inbox } = useQuery({
    queryKey: ["inbox"],
    queryFn: () => fetchInbox(),
  });

  useEffect(() => {
    if (inbox && inbox.some((m: any) => !m.read_at)) {
      markRead({ data: {} }).then(() => {
        qc.invalidateQueries({ queryKey: ["inbox-unread"] });
      });
    }
  }, [inbox, markRead, qc]);

  const { data: orders } = useQuery({
    queryKey: ["orders-with-messages"],
    queryFn: async () => {
      const { data } = await supabase
        .from("orders")
        .select("id, order_code, service_name, title, status, updated_at, messages(count)")
        .order("updated_at", { ascending: false });
      return data ?? [];
    },
  });

  async function download(path: string) {
    try {
      const { url } = await sign({ data: { path } });
      const a = document.createElement("a"); a.href = url; a.click();
    } catch (e: any) { toast.error(e?.message ?? "Failed"); }
  }

  async function downloadReceipt(orderId: string) {
    try {
      const { data: order, error } = await supabase.from("orders").select("*").eq("id", orderId).maybeSingle();
      if (error || !order) throw new Error("Order not found");
      const { data: prof } = await supabase.from("profiles").select("first_name,last_name").eq("id", order.user_id).maybeSingle();
      const name = prof ? `${prof.first_name ?? ""} ${prof.last_name ?? ""}`.trim() : undefined;
      generateReceiptPdf(order as any, name);
    } catch (e: any) { toast.error(e?.message ?? "Failed"); }
  }

  type Item =
    | { kind: "inbox"; id: string; at: string; data: any }
    | { kind: "order"; id: string; at: string; data: any };

  const items = useMemo<Item[]>(() => {
    const list: Item[] = [];
    for (const m of inbox ?? []) list.push({ kind: "inbox", id: `i-${m.id}`, at: m.created_at, data: m });
    for (const o of orders ?? []) {
      const count = (o as any).messages?.[0]?.count ?? 0;
      if (count > 0) list.push({ kind: "order", id: `o-${o.id}`, at: o.updated_at, data: o });
    }
    list.sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime());
    return list;
  }, [inbox, orders]);

  return (
    <AppShell>
      <h1 className="font-display text-4xl">Messages</h1>
      <p className="mt-2 text-muted-foreground">Inbox notifications and order conversations.</p>

      <div className="mt-6 space-y-3">
        {items.length === 0 && (
          <Card className="p-10 text-center text-sm text-muted-foreground">No messages yet.</Card>
        )}

        {items.map(item => {
          if (item.kind === "order") {
            const o = item.data;
            const count = o.messages?.[0]?.count ?? 0;
            return (
              <Card key={item.id} className="overflow-hidden">
                <Link
                  to="/orders/$id"
                  params={{ id: o.id }}
                  className="flex w-full items-start gap-3 p-4 hover:bg-secondary/40"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-full px-2 py-0.5 text-xs font-medium text-white bg-blue-600">
                        Order chat
                      </span>
                      <p className="font-semibold truncate">
                        {o.title || o.service_name} <span className="text-muted-foreground font-mono">· {o.order_code}</span>
                      </p>
                    </div>
                    <p className="mt-1 text-sm text-muted-foreground">
                      <MessageSquare className="inline h-3.5 w-3.5 mr-1" />
                      {count} message{count === 1 ? "" : "s"} in this order
                    </p>
                    <p className="mt-1 text-xs text-muted-foreground">{new Date(o.updated_at).toLocaleString()}</p>
                  </div>
                  <ChevronRight className="mt-1 h-4 w-4 shrink-0 text-muted-foreground" />
                </Link>
              </Card>
            );
          }

          const m = item.data;
          const isOpen = openId === m.id;
          const preview = (m.body ?? "").replace(/\s+/g, " ").trim().slice(0, 120);
          const hasMore = (m.body ?? "").length > 120;
          return (
            <Card key={item.id} className={`overflow-hidden ${!m.read_at ? "border-l-4 border-l-red-600" : ""}`}>
              <button
                type="button"
                onClick={() => setOpenId(isOpen ? null : m.id)}
                className="flex w-full items-start gap-3 p-4 text-left hover:bg-secondary/40"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    {m.category && (
                      <span
                        className="rounded-full px-2 py-0.5 text-xs font-medium text-white"
                        style={{ backgroundColor: m.color || "#3b82f6" }}
                      >
                        {m.category}
                      </span>
                    )}
                    {m.subject && <p className="font-semibold truncate">{m.subject}</p>}
                  </div>
                  {!isOpen && (
                    <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">
                      {preview}{hasMore ? "…" : ""}
                    </p>
                  )}
                  <p className="mt-1 text-xs text-muted-foreground">{new Date(m.created_at).toLocaleString()}</p>
                </div>
                {isOpen
                  ? <ChevronDown className="mt-1 h-4 w-4 shrink-0 text-muted-foreground" />
                  : <ChevronRight className="mt-1 h-4 w-4 shrink-0 text-muted-foreground" />}
              </button>
              {isOpen && (
                <div className="border-t border-border bg-secondary/20 p-4">
                  <p className="text-sm whitespace-pre-wrap">{m.body}</p>
                  {Array.isArray(m.admin_files) && m.admin_files.length > 0 && (
                    <ul className="mt-3 space-y-1">
                      {m.admin_files.map((f: any, i: number) => (
                        <li key={i} className="flex items-center justify-between gap-2 rounded-md border border-border bg-card p-2 text-sm">
                          <div className="flex items-center gap-2 min-w-0">
                            <FileIcon className="h-4 w-4 shrink-0 text-muted-foreground" />
                            <span className="truncate">{f.name}</span>
                          </div>
                          <Button size="sm" variant="outline" onClick={() => download(f.path)}>
                            <Download className="h-4 w-4 mr-1" /> Download
                          </Button>
                        </li>
                      ))}
                    </ul>
                  )}
                  {m.category === "Receipt" && m.cta_href && (
                    <div className="mt-3 flex justify-end">
                      <Button size="sm" onClick={() => downloadReceipt(String(m.cta_href).replace(/^\/orders\//, ""))}>
                        <Download className="h-4 w-4 mr-1" /> Download receipt (PDF)
                      </Button>
                    </div>
                  )}
                  {m.cta_label && m.cta_href && m.category !== "Receipt" && (
                    <div className="mt-3 flex justify-end">
                      <Button asChild size="sm">
                        <Link to={m.cta_href}>{m.cta_label}</Link>
                      </Button>
                    </div>
                  )}
                </div>
              )}
            </Card>
          );
        })}
      </div>
    </AppShell>
  );
}
