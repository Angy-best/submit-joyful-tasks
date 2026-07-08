import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { AppShell } from "@/components/AppShell";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { useServerFn } from "@tanstack/react-start";
import { listInbox, markInboxRead } from "@/lib/messages.functions";
import { useEffect } from "react";

export const Route = createFileRoute("/_authenticated/messages")({
  head: () => ({ meta: [{ title: "Messages · Submit Tasks" }] }),
  component: MessagesPage,
});

function MessagesPage() {
  const qc = useQueryClient();
  const fetchInbox = useServerFn(listInbox);
  const markRead = useServerFn(markInboxRead);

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
        .select("id, order_code, service_name, status, messages(count)")
        .order("updated_at", { ascending: false });
      return data ?? [];
    },
  });

  return (
    <AppShell>
      <h1 className="font-display text-4xl">Messages</h1>
      <p className="mt-2 text-muted-foreground">Inbox notifications and order conversations.</p>

      {inbox && inbox.length > 0 && (
        <div className="mt-6">
          <h2 className="font-display text-xl mb-3">Inbox</h2>
          <div className="space-y-3">
            {inbox.map((m: any) => (
              <Card key={m.id} className={`p-4 ${!m.read_at ? "border-l-4 border-l-red-600" : ""}`}>
                {m.subject && <p className="font-semibold">{m.subject}</p>}
                <p className="mt-1 text-sm whitespace-pre-wrap">{m.body}</p>
                <div className="mt-3 flex items-center justify-between">
                  <span className="text-xs text-muted-foreground">{new Date(m.created_at).toLocaleString()}</span>
                  {m.cta_label && m.cta_href && (
                    <Button asChild size="sm">
                      <Link to={m.cta_href}>{m.cta_label}</Link>
                    </Button>
                  )}
                </div>
              </Card>
            ))}
          </div>
        </div>
      )}

      <h2 className="font-display text-xl mt-8 mb-3">Order conversations</h2>
      <Card className="divide-y divide-border">
        {(orders ?? []).map((o: any) => (
          <Link key={o.id} to="/orders/$id" params={{ id: o.id }} className="flex items-center justify-between p-4 hover:bg-secondary/50">
            <div>
              <p className="font-medium">{o.service_name}</p>
              <p className="text-xs text-muted-foreground font-mono">{o.order_code}</p>
            </div>
            <span className="text-xs text-muted-foreground">{o.messages?.[0]?.count ?? 0} messages</span>
          </Link>
        ))}
        {(!orders || orders.length === 0) && <div className="p-10 text-center text-sm text-muted-foreground">No orders yet.</div>}
      </Card>
    </AppShell>
  );
}
