import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { toast } from "sonner";
import { AppShell } from "@/components/AppShell";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { LifeBuoy } from "lucide-react";
import {
  createSupportTicket,
  listMyTickets,
  getTicketThread,
  replyToTicket,
} from "@/lib/support.functions";

export const Route = createFileRoute("/_authenticated/support")({
  head: () => ({ meta: [{ title: "Support · Submit Tasks" }] }),
  component: SupportPage,
});

function SupportPage() {
  const qc = useQueryClient();
  const create = useServerFn(createSupportTicket);
  const listFn = useServerFn(listMyTickets);
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [openTicket, setOpenTicket] = useState<string | null>(null);

  const { data: tickets } = useQuery({
    queryKey: ["my-tickets"],
    queryFn: async () => await listFn(),
  });

  const createMut = useMutation({
    mutationFn: async () => await create({ data: { subject, body } }),
    onSuccess: () => {
      toast.success("Ticket created, we will be in touch shortly.");
      setSubject(""); setBody("");
      qc.invalidateQueries({ queryKey: ["my-tickets"] });
    },
    onError: (e: any) => toast.error(e?.message ?? "Could not create ticket"),
  });

  return (
    <AppShell>
      <div className="flex items-center gap-3">
        <LifeBuoy className="h-5 w-5 shrink-0 text-accent sm:h-6 sm:w-6" />
        <h1 className="font-display text-2xl sm:text-4xl">Support</h1>
      </div>
      <p className="mt-2 text-sm text-muted-foreground sm:text-base">Open a ticket and our team will reply here.</p>

      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
        <Card className="p-4 sm:p-6 min-w-0">
          <h2 className="font-display text-xl sm:text-2xl">New ticket</h2>
          <form
            className="mt-4 grid gap-3"
            onSubmit={(e) => { e.preventDefault(); if (!createMut.isPending) createMut.mutate(); }}
          >
            <div>
              <Label htmlFor="subject">Title</Label>
              <Input id="subject" required minLength={3} maxLength={200}
                value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="Short summary of your issue" />
            </div>
            <div>
              <Label htmlFor="body">Message</Label>
              <Textarea id="body" required minLength={10} maxLength={5000} rows={6}
                value={body} onChange={(e) => setBody(e.target.value)} placeholder="Describe your question or issue in detail." />
            </div>
            <div className="flex justify-start">
              <Button type="submit" disabled={createMut.isPending}>
                {createMut.isPending ? "Creating…" : "Create ticket"}
              </Button>
            </div>
          </form>
        </Card>

        <Card className="p-4 min-w-0">
          <h3 className="font-display text-xl px-2">Your tickets</h3>
          <div className="mt-2 divide-y divide-border">
            {(tickets ?? []).length === 0 && (
              <p className="p-3 text-sm text-muted-foreground">No tickets yet.</p>
            )}
            {(tickets ?? []).map((t: any) => (
              <button key={t.id} onClick={() => setOpenTicket(t.id)}
                className="w-full text-left px-3 py-3 hover:bg-muted/60 rounded-md min-w-0">
                <div className="flex items-center justify-between gap-2">
                  <p className="font-medium break-words min-w-0 flex-1">{t.subject}</p>
                  <span className="text-xs uppercase tracking-wide text-muted-foreground shrink-0">{t.status}</span>
                </div>
                <p className="text-xs text-muted-foreground break-words">{t.body}</p>
              </button>
            ))}
          </div>
        </Card>
      </div>

      {openTicket && <TicketThread ticketId={openTicket} onClose={() => setOpenTicket(null)} />}
    </AppShell>
  );
}

function TicketThread({ ticketId, onClose }: { ticketId: string; onClose: () => void }) {
  const qc = useQueryClient();
  const getFn = useServerFn(getTicketThread);
  const reply = useServerFn(replyToTicket);
  const [msg, setMsg] = useState("");

  const { data } = useQuery({
    queryKey: ["ticket", ticketId],
    queryFn: async () => await getFn({ data: { ticketId } }),
  });

  const replyMut = useMutation({
    mutationFn: async () => await reply({ data: { ticketId, body: msg } }),
    onSuccess: () => {
      setMsg("");
      qc.invalidateQueries({ queryKey: ["ticket", ticketId] });
      qc.invalidateQueries({ queryKey: ["my-tickets"] });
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
          {data && (
            <Bubble from="you" body={data.ticket.body} at={data.ticket.created_at} />
          )}
          {(data?.replies ?? []).map((r: any) => (
            <Bubble key={r.id} from={r.from_admin ? "support" : "you"} body={r.body} at={r.created_at} />
          ))}
        </div>
        <div className="border-t border-border p-3">
          <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (msg.trim() && !replyMut.isPending) replyMut.mutate(); }}>
            <Input value={msg} onChange={(e) => setMsg(e.target.value)} placeholder="Type your reply…" />
            <Button type="submit" disabled={!msg.trim() || replyMut.isPending}>Send</Button>
          </form>
        </div>
      </Card>
    </div>
  );
}

function Bubble({ from, body, at }: { from: "you" | "support"; body: string; at: string }) {
  const mine = from === "you";
  return (
    <div className={mine ? "flex justify-end" : "flex justify-start"}>
      <div className={"max-w-[80%] rounded-lg px-3 py-2 text-sm " + (mine ? "bg-primary text-primary-foreground" : "bg-muted")}>
        <p className="whitespace-pre-wrap">{body}</p>
        <p className={"mt-1 text-[10px] " + (mine ? "text-primary-foreground/70" : "text-muted-foreground")}>
          {new Date(at).toLocaleString()} · {mine ? "You" : "Support"}
        </p>
      </div>
    </div>
  );
}
