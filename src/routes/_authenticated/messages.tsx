import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { AppShell } from "@/components/AppShell";
import { Card } from "@/components/ui/card";

export const Route = createFileRoute("/_authenticated/messages")({
  head: () => ({ meta: [{ title: "Messages · Submit Tasks" }] }),
  component: MessagesPage,
});

function MessagesPage() {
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
      <p className="mt-2 text-muted-foreground">Conversations are attached to each order.</p>
      <Card className="mt-6 divide-y divide-border">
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
