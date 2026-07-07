import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { toast } from "sonner";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  adminListTickets,
  getTicketThread,
  replyToTicket,
} from "@/lib/support.functions";

export const Route = createFileRoute("/_authenticated/admin/support")({
  head: () => ({ meta: [{ title: "Admin — Support" }, { name: "robots", content: "noindex" }] }),
  component: AdminSupportPage,
});

function AdminSupportPage() {
  const listFn = useServerFn(adminListTickets);
  const [open, setOpen] = useState<string | null>(null);
  const { data: tickets } = useQuery({
    queryKey: ["admin-tickets"],
    queryFn: async () => await listFn(),
  });

  return (
    <div>
      <h2 className="font-display text-2xl">Support tickets</h2>
      <div className="mt-4 grid gap-3">
        {(tickets ?? []).length === 0 && <p className="text-sm text-muted-foreground">No tickets yet.</p>}
        {(tickets ?? []).map((t: any) => (
          <Card key={t.id} className="p-4 cursor-pointer hover:border-accent" onClick={() => setOpen(t.id)}>
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="font-medium truncate">{t.subject}</p>
                <p className="text-xs text-muted-foreground truncate">{t.body}</p>
              </div>
              <span className="text-xs uppercase tracking-wide text-muted-foreground">{t.status}</span>
            </div>
            <p className="mt-2 text-[11px] text-muted-foreground">
              Updated {new Date(t.updated_at).toLocaleString()}
            </p>
          </Card>
        ))}
      </div>
      {open && <AdminThread ticketId={open} onClose={() => setOpen(null)} />}
    </div>
  );
}

function AdminThread({ ticketId, onClose }: { ticketId: string; onClose: () => void }) {
  const qc = useQueryClient();
  const getFn = useServerFn(getTicketThread);
  const reply = useServerFn(replyToTicket);
  const [msg, setMsg] = useState("");

  const { data } = useQuery({
    queryKey: ["admin-ticket", ticketId],
    queryFn: async () => await getFn({ data: { ticketId } }),
  });

  const replyMut = useMutation({
    mutationFn: async () => await reply({ data: { ticketId, body: msg } }),
    onSuccess: () => {
      setMsg("");
      qc.invalidateQueries({ queryKey: ["admin-ticket", ticketId] });
      qc.invalidateQueries({ queryKey: ["admin-tickets"] });
    },
    onError: (e: any) => toast.error(e?.message ?? "Could not send reply"),
  });

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-background/70 p-4" onClick={onClose}>
      <Card className="w-full max-w-2xl max-h-[85vh] flex flex-col p-0" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between border-b border-border p-4">
          <div>
            <p className="font-display text-xl">{data?.ticket?.subject ?? "Ticket"}</p>
            <p className="text-xs text-muted-foreground uppercase tracking-wide">{data?.ticket?.status}</p>
          </div>
          <button className="text-sm text-muted-foreground hover:text-foreground" onClick={onClose}>Close</button>
        </div>
        <div className="flex-1 overflow-auto p-4 space-y-3">
          {data && <Bubble mine={false} body={data.ticket.body} at={data.ticket.created_at} who="Customer" />}
          {(data?.replies ?? []).map((r: any) => (
            <Bubble key={r.id} mine={!!r.from_admin} body={r.body} at={r.created_at} who={r.from_admin ? "Support" : "Customer"} />
          ))}
        </div>
        <div className="border-t border-border p-3">
          <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (msg.trim() && !replyMut.isPending) replyMut.mutate(); }}>
            <Input value={msg} onChange={(e) => setMsg(e.target.value)} placeholder="Reply as Support…" />
            <Button type="submit" disabled={!msg.trim() || replyMut.isPending}>Send</Button>
          </form>
        </div>
      </Card>
    </div>
  );
}

function Bubble({ mine, body, at, who }: { mine: boolean; body: string; at: string; who: string }) {
  return (
    <div className={mine ? "flex justify-end" : "flex justify-start"}>
      <div className={"max-w-[80%] rounded-lg px-3 py-2 text-sm " + (mine ? "bg-primary text-primary-foreground" : "bg-muted")}>
        <p className="whitespace-pre-wrap">{body}</p>
        <p className={"mt-1 text-[10px] " + (mine ? "text-primary-foreground/70" : "text-muted-foreground")}>
          {new Date(at).toLocaleString()} · {who}
        </p>
      </div>
    </div>
  );
}
