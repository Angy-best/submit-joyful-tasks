import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { AppShell } from "@/components/AppShell";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { useServerFn } from "@tanstack/react-start";
import { listInbox, markInboxRead, signInboxAttachment, deleteInboxMessage } from "@/lib/messages.functions";
import { useEffect, useState } from "react";
import { Download, File as FileIcon, ChevronDown, ChevronRight, MoreVertical, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { generateReceiptPdf } from "@/lib/receipt";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";

export const Route = createFileRoute("/_authenticated/messages")({
  head: () => ({ meta: [{ title: "Messages · Submit Tasks" }] }),
  component: MessagesPage,
});

function MessagesPage() {
  const qc = useQueryClient();
  const fetchInbox = useServerFn(listInbox);
  const markRead = useServerFn(markInboxRead);
  const sign = useServerFn(signInboxAttachment);
  const removeMsg = useServerFn(deleteInboxMessage);
  const [openId, setOpenId] = useState<string | null>(null);
  const [confirmId, setConfirmId] = useState<string | null>(null);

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

  async function confirmDelete() {
    if (!confirmId) return;
    try {
      await removeMsg({ data: { id: confirmId } });
      toast.success("Message deleted");
      qc.invalidateQueries({ queryKey: ["inbox"] });
      qc.invalidateQueries({ queryKey: ["inbox-unread"] });
    } catch (e: any) {
      toast.error(e?.message ?? "Could not delete");
    } finally {
      setConfirmId(null);
    }
  }

  const messages = inbox ?? [];

  return (
    <AppShell>
      <h1 className="font-display text-4xl">Messages</h1>
      <p className="mt-2 text-muted-foreground">Inbox notifications from Submit Tasks.</p>

      <div className="mt-6 space-y-3">
        {messages.length === 0 && (
          <Card className="p-10 text-center text-sm text-muted-foreground">No messages yet.</Card>
        )}

        {messages.map((m: any) => {
          const isOpen = openId === m.id;
          const preview = (m.body ?? "").replace(/\s+/g, " ").trim().slice(0, 120);
          const hasMore = (m.body ?? "").length > 120;
          return (
            <Card key={m.id} className={`overflow-hidden ${!m.read_at ? "border-l-4 border-l-red-600" : ""}`}>
              <div className="flex items-start">
                <button
                  type="button"
                  onClick={() => setOpenId(isOpen ? null : m.id)}
                  className="flex min-w-0 flex-1 items-start gap-3 p-4 text-left hover:bg-secondary/40"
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
                      {m.subject && <p className="font-semibold break-words">{m.subject}</p>}
                    </div>
                    {!isOpen && (
                      <p className="mt-1 line-clamp-2 text-sm text-muted-foreground break-words">
                        {preview}{hasMore ? "…" : ""}
                      </p>
                    )}
                    <p className="mt-1 text-xs text-muted-foreground">{new Date(m.created_at).toLocaleString()}</p>
                  </div>
                  {isOpen
                    ? <ChevronDown className="mt-1 h-4 w-4 shrink-0 text-muted-foreground" />
                    : <ChevronRight className="mt-1 h-4 w-4 shrink-0 text-muted-foreground" />}
                </button>
                <div className="p-2">
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button size="icon" variant="ghost" aria-label="Message actions">
                        <MoreVertical className="h-4 w-4" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      <DropdownMenuItem
                        className="text-red-600 focus:text-red-600"
                        onClick={() => setConfirmId(m.id)}
                      >
                        <Trash2 className="mr-2 h-4 w-4" /> Delete
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
              </div>
              {isOpen && (
                <div className="border-t border-border bg-secondary/20 p-4">
                  <p className="text-sm whitespace-pre-wrap break-words">{m.body}</p>
                  {Array.isArray(m.admin_files) && m.admin_files.length > 0 && (
                    <ul className="mt-3 space-y-1">
                      {m.admin_files.map((f: any, i: number) => (
                        <li key={i} className="grid grid-cols-1 gap-2 rounded-md border border-border bg-card p-2 text-sm sm:grid-cols-[minmax(0,1fr)_auto] sm:items-start">
                          <div className="flex min-w-0 items-start gap-2">
                            <FileIcon className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
                            <span className="min-w-0 break-words">{f.name}</span>
                          </div>
                          <Button size="sm" variant="outline" className="justify-self-start sm:justify-self-end" onClick={() => download(f.path)}>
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

      <AlertDialog open={!!confirmId} onOpenChange={(o) => !o && setConfirmId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this message?</AlertDialogTitle>
            <AlertDialogDescription>This cannot be undone.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>No</AlertDialogCancel>
            <AlertDialogAction onClick={confirmDelete}>Yes, delete</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </AppShell>
  );
}
