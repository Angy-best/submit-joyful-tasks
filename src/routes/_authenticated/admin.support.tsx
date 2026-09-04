import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { toast } from "sonner";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Plus, Trash2, Eye, EyeOff } from "lucide-react";
import {
  adminListTickets,
  getTicketThread,
  replyToTicket,
  signTicketAttachment,
} from "@/lib/support.functions";
import { AttachmentPicker, AttachmentList, type Attachment } from "@/components/AttachmentPicker";
import { adminShareTicket, adminListSharedTicketIds } from "@/lib/reviews.functions";
import { adminListFaqs, adminCreateFaq, adminUpdateFaq, adminDeleteFaq } from "@/lib/faqs.functions";

export const Route = createFileRoute("/_authenticated/admin/support")({
  head: () => ({ meta: [{ title: "Admin · Support" }, { name: "robots", content: "noindex" }] }),
  validateSearch: (s: Record<string, unknown>) => ({
    review: typeof s["review"] === "string" ? (s["review"] as string) : undefined,
  }),
  component: AdminSupportPage,
});

function Section({ title, subtitle, defaultOpen, children }: { title: string; subtitle?: string; defaultOpen?: boolean; children: React.ReactNode }) {
  const [open, setOpen] = useState(!!defaultOpen);
  return (
    <Card className="p-4 sm:p-6">
      <button type="button" className="flex w-full items-start justify-between gap-3 text-left" onClick={() => setOpen((v) => !v)}>
        <div className="min-w-0">
          <h2 className="font-display text-2xl">{title}</h2>
          {subtitle && <p className="mt-1 text-sm text-muted-foreground">{subtitle}</p>}
        </div>
        <ChevronDown className={`mt-1 h-5 w-5 shrink-0 transition-transform ${open ? "rotate-180" : ""}`} />
      </button>
      {open && <div className="mt-5">{children}</div>}
    </Card>
  );
}

function AdminSupportPage() {
  const search = Route.useSearch();
  return (
    <div className="space-y-6">
      <Section title="Support tickets" subtitle="Messages and tickets sent by customers." defaultOpen>
        <TicketsCard />
      </Section>
      <Section title="Task reviews" subtitle="Feedback customers sent about delivered tasks." defaultOpen={!!search.review}>
        <TaskReviewsCard highlightUser={search.review} />
      </Section>
      <Section title="FAQs" subtitle="Visible FAQs appear on the landing page below reviews.">
        <FaqCard />
      </Section>
    </div>
  );
}

function TaskReviewsCard({ highlightUser }: { highlightUser?: string | undefined }) {
  const listFn = useServerFn(adminListTaskReviews);
  const { data } = useQuery({ queryKey: ["admin-task-reviews"], queryFn: () => listFn() });
  const [openUser, setOpenUser] = useState<string | null>(highlightUser ?? null);
  const groups = (data ?? []) as any[];

  if (groups.length === 0) return <p className="text-sm text-muted-foreground">No task reviews yet.</p>;

  return (
    <div className="divide-y divide-border rounded-md border border-border">
      {groups.map((g: any) => {
        const isOpen = openUser === g.user_id;
        return (
          <div key={g.user_id} className={highlightUser === g.user_id ? "bg-red-500/5" : ""}>
            <button
              type="button"
              className="flex w-full items-center justify-between gap-3 p-4 text-left"
              onClick={() => setOpenUser(isOpen ? null : g.user_id)}
            >
              <div className="min-w-0">
                <p className="truncate font-medium">{g.name}</p>
                <p className="truncate text-xs text-muted-foreground">
                  {g.email ?? ""}{g.user_code ? ` · ${g.user_code}` : ""} · {g.reviews.length} review{g.reviews.length === 1 ? "" : "s"}
                </p>
              </div>
              <ChevronDown className={`h-4 w-4 shrink-0 transition-transform ${isOpen ? "rotate-180" : ""}`} />
            </button>
            {isOpen && (
              <ul className="space-y-3 px-4 pb-4">
                {g.reviews.map((r: any) => (
                  <li key={r.id} className="rounded-md border border-border p-3">
                    <p className="text-xs text-muted-foreground">
                      {new Date(r.created_at).toLocaleString()}{r.order_code ? ` · ${r.order_code}` : ""}{r.service_name ? ` · ${r.service_name}` : ""}
                    </p>
                    <p className="mt-2 whitespace-pre-wrap break-words text-sm">{r.body}</p>
                    <Link to="/admin/orders/$id" params={{ id: r.order_id }} className="mt-3 inline-block">
                      <Button size="sm" variant="outline">Open this task</Button>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </div>
        );
      })}
    </div>
  );
}

function TicketsCard() {
  const qc = useQueryClient();
  const listFn = useServerFn(adminListTickets);
  const sharedIdsFn = useServerFn(adminListSharedTicketIds);
  const share = useServerFn(adminShareTicket);
  const [open, setOpen] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<{ id: string; share: boolean } | null>(null);

  const { data: tickets } = useQuery({ queryKey: ["admin-tickets"], queryFn: () => listFn() });
  const { data: sharedIds } = useQuery({ queryKey: ["admin-shared-ids"], queryFn: () => sharedIdsFn() });
  const sharedSet = new Set(sharedIds ?? []);

  async function doShare() {
    if (!confirm) return;
    try {
      await share({ data: { ticketId: confirm.id, share: confirm.share } });
      toast.success(confirm.share ? "Shared to landing page" : "Removed from landing page");
      qc.invalidateQueries({ queryKey: ["admin-shared-ids"] });
    } catch (e: any) { toast.error(e?.message ?? "Failed"); }
    finally { setConfirm(null); }
  }

  return (
    <div>
      <h2 className="font-display text-2xl">Support tickets</h2>
      <p className="mt-1 text-sm text-muted-foreground">Reviews come in here. Toggle "Share on landing page" to publish the customer's feedback publicly.</p>
      <div className="mt-4 grid gap-3">
        {(tickets ?? []).length === 0 && <p className="text-sm text-muted-foreground">No tickets yet.</p>}
        {(tickets ?? []).map((t: any) => {
          const isShared = sharedSet.has(t.id);
          const isFeedback = typeof t.subject === "string" && t.subject.startsWith("Feedback");
          return (
            <Card key={t.id} className="p-4">
              <div className="flex items-start justify-between gap-2">
                <button className="min-w-0 flex-1 text-left" onClick={() => setOpen(t.id)}>
                  <p className="font-medium truncate">{t.subject}</p>
                  {t.is_outside && (
                    <p className="mt-1 text-[11px]">
                      <span className="rounded bg-destructive/15 px-1.5 py-0.5 font-medium text-destructive">Outside Message</span>
                      <span className="ml-2 text-muted-foreground">
                        {t.user_id ? "Registered user" : "Not a registered user"}
                        {t.contact_name ? ` · ${t.contact_name}` : ""}
                        {t.contact_email ? ` · ${t.contact_email}` : ""}
                        {t.contact_phone ? ` · ${t.contact_phone}` : ""}
                      </span>
                    </p>
                  )}
                  <p className="text-xs text-muted-foreground line-clamp-2">{t.body}</p>
                  <p className="mt-2 text-[11px] text-muted-foreground">Updated {new Date(t.updated_at).toLocaleString()}</p>
                </button>
                <div className="flex flex-col items-end gap-1 shrink-0">
                  <span className="text-xs uppercase tracking-wide text-muted-foreground">{t.status}</span>

                  {isFeedback && (
                    <label className="flex items-center gap-2 text-xs">
                      <span className="text-muted-foreground">Share on landing</span>
                      <Switch
                        checked={isShared}
                        onCheckedChange={(v) => setConfirm({ id: t.id, share: !!v })}
                      />
                    </label>
                  )}
                </div>
              </div>
            </Card>
          );
        })}
      </div>
      {open && <AdminThread ticketId={open} onClose={() => setOpen(null)} />}
      <AlertDialog open={!!confirm} onOpenChange={(o) => !o && setConfirm(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{confirm?.share ? "Share this review publicly?" : "Remove from landing page?"}</AlertDialogTitle>
            <AlertDialogDescription>
              {confirm?.share
                ? "The customer's feedback body will be visible to everyone on the landing page. Your reply is not shared."
                : "This review will no longer appear on the landing page."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>No</AlertDialogCancel>
            <AlertDialogAction onClick={doShare}>Yes, confirm</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function AdminThread({ ticketId, onClose }: { ticketId: string; onClose: () => void }) {
  const qc = useQueryClient();
  const getFn = useServerFn(getTicketThread);
  const reply = useServerFn(replyToTicket);
  const signFn = useServerFn(signTicketAttachment);
  const [msg, setMsg] = useState("");
  const [replyFiles, setReplyFiles] = useState<Attachment[]>([]);

  async function download(path: string) {
    try {
      const { url } = await signFn({ data: { ticketId, path } });
      const a = document.createElement("a"); a.href = url; a.click();
    } catch (e: any) { toast.error(e?.message ?? "Could not download"); }
  }

  const { data } = useQuery({
    queryKey: ["admin-ticket", ticketId],
    queryFn: async () => await getFn({ data: { ticketId } }),
  });

  const replyMut = useMutation({
    mutationFn: async () => await reply({ data: { ticketId, body: msg, attachments: replyFiles } }),
    onSuccess: () => {
      setMsg(""); setReplyFiles([]);
      toast.success("Reply sent to the user's Messages inbox");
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
          {data && <Bubble mine={false} body={data.ticket.body} at={data.ticket.created_at} who="Customer" files={(data.ticket as any).attachments} onDownload={download} />}
          {(data?.replies ?? []).map((r: any) => (
            <Bubble key={r.id} mine={!!r.from_admin} body={r.body} at={r.created_at} who={r.from_admin ? "Support" : "Customer"} files={r.attachments} onDownload={download} />
          ))}
        </div>
        <div className="border-t border-border p-3">
          <form className="space-y-2" onSubmit={(e) => { e.preventDefault(); if (msg.trim() && !replyMut.isPending) replyMut.mutate(); }}>
            <div className="flex gap-2">
              <AttachmentPicker value={replyFiles} onChange={setReplyFiles} folder={`support-admin/${ticketId}`} compact allowMultiple />
              <Input value={msg} onChange={(e) => setMsg(e.target.value)} placeholder="Reply as Support…" />
              <Button type="submit" disabled={!msg.trim() || replyMut.isPending}>Send</Button>
            </div>
            {replyFiles.length > 0 && (
              <p className="text-xs text-muted-foreground">{replyFiles.length} file{replyFiles.length === 1 ? "" : "s"} attached, they will be sent with this reply.</p>
            )}
          </form>
        </div>
      </Card>
    </div>
  );
}

function Bubble({ mine, body, at, who, files, onDownload }: { mine: boolean; body: string; at: string; who: string; files?: any[]; onDownload?: (p: string) => void }) {
  return (
    <div className={mine ? "flex justify-end" : "flex justify-start"}>
      <div className={"max-w-[80%] rounded-lg px-3 py-2 text-sm " + (mine ? "bg-primary text-primary-foreground" : "bg-muted")}>
        <p className="whitespace-pre-wrap break-words">{body}</p>
        {onDownload && <AttachmentList files={files ?? []} onDownload={onDownload} />}
        <p className={"mt-1 text-[10px] " + (mine ? "text-primary-foreground/70" : "text-muted-foreground")}>
          {new Date(at).toLocaleString()} · {who}
        </p>
      </div>
    </div>
  );
}

function FaqCard() {
  const qc = useQueryClient();
  const listFn = useServerFn(adminListFaqs);
  const createFn = useServerFn(adminCreateFaq);
  const updateFn = useServerFn(adminUpdateFaq);
  const delFn = useServerFn(adminDeleteFaq);

  const { data: faqs } = useQuery({ queryKey: ["admin-faqs"], queryFn: () => listFn() });
  const [showForm, setShowForm] = useState(false);
  const [q, setQ] = useState("");
  const [a, setA] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirmDel, setConfirmDel] = useState<string | null>(null);

  async function create(e: React.FormEvent) {
    e.preventDefault();
    if (!q.trim() || !a.trim()) return;
    setBusy(true);
    try {
      await createFn({ data: { question: q.trim(), answer: a.trim(), visible: true } });
      setQ(""); setA(""); setShowForm(false);
      toast.success("FAQ added");
      qc.invalidateQueries({ queryKey: ["admin-faqs"] });
    } catch (e: any) { toast.error(e?.message ?? "Failed"); }
    finally { setBusy(false); }
  }

  async function toggleVisible(id: string, visible: boolean) {
    try {
      await updateFn({ data: { id, visible } });
      qc.invalidateQueries({ queryKey: ["admin-faqs"] });
    } catch (e: any) { toast.error(e?.message ?? "Failed"); }
  }

  async function doDelete() {
    if (!confirmDel) return;
    try {
      await delFn({ data: { id: confirmDel } });
      toast.success("FAQ removed");
      qc.invalidateQueries({ queryKey: ["admin-faqs"] });
    } catch (e: any) { toast.error(e?.message ?? "Failed"); }
    finally { setConfirmDel(null); }
  }

  return (
    <Card className="p-6">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h2 className="font-display text-2xl">FAQs</h2>
          <p className="mt-1 text-sm text-muted-foreground">Visible FAQs appear on the landing page below reviews.</p>
        </div>
        <Button size="sm" onClick={() => setShowForm((s) => !s)}>
          <Plus className="h-4 w-4 mr-1" /> {showForm ? "Cancel" : "Add FAQ"}
        </Button>
      </div>

      {showForm && (
        <form onSubmit={create} className="mt-4 grid gap-3 rounded-lg border border-border p-4">
          <div>
            <Label>Question</Label>
            <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="What is Submit Tasks?" required />
          </div>
          <div>
            <Label>Answer</Label>
            <Textarea rows={4} value={a} onChange={(e) => setA(e.target.value)} placeholder="Type the answer…" required />
          </div>
          <div className="flex justify-end">
            <Button type="submit" disabled={busy}>{busy ? "Saving…" : "Save FAQ"}</Button>
          </div>
        </form>
      )}

      <div className="mt-6 space-y-3">
        {(faqs ?? []).length === 0 && <p className="text-sm text-muted-foreground">No FAQs yet.</p>}
        {(faqs ?? []).map((f: any) => (
          <div key={f.id} className="flex items-start justify-between gap-3 rounded-md border border-border p-3">
            <div className="min-w-0 flex-1">
              <p className="font-medium">{f.question}</p>
              <p className="mt-1 text-sm text-muted-foreground whitespace-pre-wrap">{f.answer}</p>
            </div>
            <div className="flex shrink-0 items-center gap-1">
              <Button size="sm" variant="ghost" aria-label={f.visible ? "Hide from landing" : "Show on landing"}
                onClick={() => toggleVisible(f.id, !f.visible)}>
                {f.visible ? <Eye className="h-4 w-4 text-green-600" /> : <EyeOff className="h-4 w-4 text-muted-foreground" />}
              </Button>
              <Button size="sm" variant="ghost" aria-label="Delete" onClick={() => setConfirmDel(f.id)}>
                <Trash2 className="h-4 w-4" />
              </Button>
            </div>
          </div>
        ))}
      </div>

      <AlertDialog open={!!confirmDel} onOpenChange={(o) => !o && setConfirmDel(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this FAQ?</AlertDialogTitle>
            <AlertDialogDescription>This cannot be undone.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>No</AlertDialogCancel>
            <AlertDialogAction onClick={doDelete}>Yes, delete</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  );
}
