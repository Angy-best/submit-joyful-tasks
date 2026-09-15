import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { AppShell } from "@/components/AppShell";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { extensionDates, originalExpected } from "@/lib/delivery";
import { formatUsd, formatLongDate, PRICING_LABEL, type PricingModel } from "@/lib/pricing";
import { useServerFn } from "@tanstack/react-start";
import { requestRevision } from "@/lib/orders.functions";
import { signOrderDeliverable, listOrderRevisions } from "@/lib/admin.functions";
import { RichTextView } from "@/components/RichTextEditor";
import { generateDeliverablePdf } from "@/lib/deliverable";
import { preparePdfDownload, saveDownloadUrl } from "@/lib/pdf-download";
import { ArrowLeft, RefreshCcw, Download, File as FileIcon, Paperclip, Trash2, AlertTriangle, Star } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { submitTaskReview } from "@/lib/task-reviews.functions";
import { groupAttachments } from "@/lib/attachment-groups";
import { sourceFor } from "@/lib/service-rules";

function statusTone(status: string) {
  if (status === "completed") return "bg-green-500/15 text-green-600 dark:text-green-400";
  if (status === "revision_requested" || status === "revision_in_progress") return "bg-orange-500/15 text-orange-600 dark:text-orange-400";
  if (status === "rejected" || status === "cancelled") return "bg-red-500/15 text-red-600 dark:text-red-400";
  return "bg-secondary";
}


export const Route = createFileRoute("/_authenticated/orders/$id")({
  head: () => ({ meta: [{ title: "Order · Submit Tasks" }] }),
  component: OrderDetail,
});

type Attach = { name: string; path: string; size?: number; mime?: string };

function OrderDetail() {
  const { id } = Route.useParams();
  const qc = useQueryClient();
  const revise = useServerFn(requestRevision);
  const signDeliverable = useServerFn(signOrderDeliverable);
  const listRevisions = useServerFn(listOrderRevisions);
  const [revisionOpen, setRevisionOpen] = useState(false);
  const [windowNotice, setWindowNotice] = useState(false);
  const [notes, setNotes] = useState("");
  const [revFiles, setRevFiles] = useState<Attach[]>([]);
  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [downloadingDelivery, setDownloadingDelivery] = useState(false);
  const sendReview = useServerFn(submitTaskReview);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [reviewText, setReviewText] = useState("");
  const [sendingReview, setSendingReview] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const { data: order } = useQuery({
    queryKey: ["order", id],
    queryFn: async () => {
      const { data } = await supabase.from("orders").select("*").eq("id", id).maybeSingle();
      return data;
    },
  });
  const { data: orderMessages } = useQuery({
    queryKey: ["order-messages", id],
    queryFn: async () => {
      const { data } = await supabase
        .from("messages")
        .select("id, body, is_admin, created_at")
        .eq("order_id", id)
        .order("created_at", { ascending: true });
      return data ?? [];
    },
  });
  const { data: revisions } = useQuery({
    queryKey: ["order-revisions", id],
    queryFn: () => listRevisions({ data: { orderId: id } }),
  });
  // Used only to mark which attached file is the compulsory one for this task.
  const { data: orderService } = useQuery({
    queryKey: ["order-service", (order as any)?.service_id],
    enabled: !!(order as any)?.service_id,
    queryFn: async () => {
      const { data } = await supabase.from("services").select("*").eq("id", (order as any).service_id).maybeSingle();
      return data;
    },
  });

  async function uploadTo(file: File): Promise<Attach | null> {
    const { data: auth } = await supabase.auth.getUser();
    const uid = auth.user?.id ?? "user";
    const path = `${uid}/revisions/${id}/${Date.now()}-${file.name}`;
    const { error } = await supabase.storage.from("order-uploads").upload(path, file, { upsert: false, contentType: file.type });
    if (error) { toast.error(error.message); return null; }
    return { name: file.name, path, size: file.size, mime: file.type };
  }
  async function pickAdd(files: FileList | null) {
    if (!files || files.length === 0) return;
    if (revFiles.length > 0) {
      toast.error("Only one file can be uploaded with a revision request. Delete the current file first.");
      return;
    }
    setUploading(true);
    try {
      const uploaded = await Promise.all(Array.from(files).slice(0, 1).map(uploadTo));
      setRevFiles((prev) => [...prev, ...uploaded.filter(Boolean) as Attach[]]);
    } finally { setUploading(false); if (fileRef.current) fileRef.current.value = ""; }
  }
  async function removeAttach(idx: number) {
    const f = revFiles[idx];
    if (f?.path) await supabase.storage.from("order-uploads").remove([f.path]).catch(() => {});
    setRevFiles((prev) => prev.filter((_, i) => i !== idx));
  }

  async function submitRevision() {
    if (notes.trim().length < 10) { toast.error("Please describe what needs to change (min 10 chars)"); return; }
    setSubmitting(true);
    try {
      await revise({ data: { orderId: id, notes: notes.trim(), attachments: revFiles } });
      toast.success("Revision requested");
      setRevisionOpen(false); setNotes(""); setRevFiles([]);
      qc.invalidateQueries();
    } catch (e: any) { toast.error(e?.message ?? "Could not request revision"); }
    finally { setSubmitting(false); }
  }
  async function downloadFile(path: string, name?: string) {
    const downloadTarget = preparePdfDownload();
    try {
      const { url } = await signDeliverable({ data: { orderId: id, path } });
      await saveDownloadUrl(url, name, downloadTarget);
    } catch (e: any) {
      downloadTarget?.close();
      toast.error(e?.message ?? "Failed");
    }
  }

  if (!order) return <AppShell><p>Loading…</p></AppShell>;
  const model = order.pricing_model as PricingModel;
  const deliverables: any[] = Array.isArray((order as any).completed_files) ? (order as any).completed_files : [];
  const attachmentGroups = groupAttachments((order as any).attachments, orderService ? sourceFor(orderService as any) : null);
  const revs = revisions ?? [];
  const used = order.revision_count ?? 0;
  const MAX = 3, FREE = 1, WINDOW_DAYS = 7;
  const orderStatus = order.status as string;
  const canRequest = orderStatus === "completed" && used < MAX;
  const nextIsFree = used < FREE;
  const fee = nextIsFree ? 0 : 5;
  const deliveredAt = (order as any).completed_at ?? (order as any).updated_at;
  const windowClosed = Boolean(
    deliveredAt && Date.now() - new Date(deliveredAt).getTime() > WINDOW_DAYS * 86400000,
  );
  function toggleRevision() {
    if (windowClosed) {
      setRevisionOpen(false);
      setWindowNotice(true);
      toast.error(`Revisions can no longer be requested. The ${WINDOW_DAYS} day revision window for this task has closed.`);
      return;
    }
    setRevisionOpen(!revisionOpen);
  }
  const windowNoticeBlock = windowNotice ? (
    <p className="mt-3 rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive">
      Revisions can no longer be requested. The {WINDOW_DAYS} day revision window for this task has closed.
    </p>
  ) : null;

  return (
    <AppShell>
      <button onClick={() => window.history.length > 1 ? window.history.back() : (window.location.href = "/orders")} className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="h-3 w-3" /> Back</button>
      <div className="mt-3 flex flex-wrap items-baseline justify-between gap-3">
        <div>
          <p className="text-xs uppercase tracking-wide text-muted-foreground">{order.category}</p>
          <h1 className="font-display text-4xl">{order.service_name}</h1>
          <p className="text-sm text-muted-foreground font-mono">{order.order_code}</p>
        </div>
        <div className="flex items-center gap-2">
          <span className={`rounded-full px-3 py-1 text-xs capitalize ${statusTone(orderStatus)}`}>{orderStatus.replaceAll("_", " ")}</span>
          {orderStatus === "completed" && (
            <Button size="sm" className="bg-red-600 text-white hover:bg-red-700" onClick={() => setReviewOpen(true)}>
              <Star className="mr-1 h-4 w-4" /> Review this task
            </Button>
          )}
        </div>
      </div>

      <Dialog open={reviewOpen} onOpenChange={(o) => { setReviewOpen(o); if (!o) setReviewText(""); }}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Review this task</DialogTitle>
            <DialogDescription>
              Tell us how satisfied you are with this task delivered and what you liked or disliked about the completed task.
            </DialogDescription>
          </DialogHeader>
          <Textarea
            rows={6}
            value={reviewText}
            onChange={(e) => setReviewText(e.target.value)}
            placeholder="Write your review here."
          />
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setReviewOpen(false)}>Cancel</Button>
            <Button
              className="bg-red-600 text-white hover:bg-red-700"
              disabled={sendingReview || reviewText.trim().length < 3}
              onClick={async () => {
                setSendingReview(true);
                try {
                  await sendReview({ data: { orderId: id, body: reviewText.trim() } });
                  toast.success("Sent successful. Thank you for your feedback.");
                  setReviewOpen(false);
                  setReviewText("");
                } catch (e: any) {
                  toast.error(e?.message ?? "Could not send your review");
                } finally {
                  setSendingReview(false);
                }
              }}
            >
              {sendingReview ? "Sending…" : "Send review"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <div className="mt-8 grid gap-6 lg:grid-cols-[1fr_320px]">
        <div className="space-y-4">
          {orderStatus === "rejected" && (
            <Card className="border-2 border-red-500/60 bg-red-500/10 p-5">
              <div className="flex items-start gap-3">
                <AlertTriangle className="mt-0.5 h-6 w-6 shrink-0 text-red-600 dark:text-red-400" />
                <div className="min-w-0">
                  <div className="inline-flex rounded-full bg-red-500/20 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-red-600 dark:text-red-400">Rejected</div>
                  <h2 className="mt-2 break-words font-display text-xl text-red-700 dark:text-red-300">This task was rejected</h2>
                  <p className="mt-2 text-xs font-medium uppercase tracking-wide text-red-600/80 dark:text-red-400/80">Reason</p>
                  <p className="mt-1 whitespace-pre-line break-words text-sm">{(order as any).rejection_reason || "No reason was provided."}</p>
                  <p className="mt-3 text-sm font-semibold">You can fix your error and reorder.</p>
                  <Button
                    variant="destructive"
                    className="mt-4"
                    onClick={() => { window.location.href = String((order as any).reorder_href || "/services"); }}
                  >
                    Re-order this task
                  </Button>
                </div>
              </div>
            </Card>
          )}

          {/* Revision history — newest at top */}
          {[...revs].reverse().map((r: any, idx) => {
            const number = revs.length - idx;
            const userFiles: any[] = Array.isArray(r.attachments) ? r.attachments : [];
            const adminFiles: any[] = Array.isArray(r.admin_files) ? r.admin_files : [];
            return (
              <Card key={r.id} className="p-5 border-orange-500/30">
                <div className="flex items-center justify-between">
                  <div>
                    <span className="inline-block rounded-full bg-orange-500/15 px-2 py-0.5 text-[10px] font-medium text-orange-600 dark:text-orange-400">Revision #{number}</span>
                    <p className="text-xs text-muted-foreground mt-1">Requested {new Date(r.created_at).toLocaleString()}</p>
                  </div>
                  {r.admin_replied_at && (
                    <span className="inline-block rounded-full bg-green-500/15 px-2 py-0.5 text-[10px] font-medium text-green-600 dark:text-green-400">Delivered</span>
                  )}
                </div>
                <p className="mt-3 text-xs uppercase tracking-wide text-muted-foreground">Your request</p>
                <p className="mt-1 whitespace-pre-line text-sm">{r.notes}</p>
                {userFiles.length > 0 && (
                  <ul className="mt-2 space-y-1">
                    {userFiles.map((f, i) => (
                          <li key={i} className="grid grid-cols-1 gap-2 rounded-md border border-border p-2 text-sm sm:grid-cols-[minmax(0,1fr)_auto] sm:items-start">
                            <span className="flex min-w-0 items-start gap-2 overflow-wrap-anywhere"><FileIcon className="mt-0.5 h-3 w-3 shrink-0" />{f.name}</span>
                            <Button size="sm" variant="outline" className="justify-self-start sm:justify-self-end" onClick={() => downloadFile(f.path, f.name)}><Download className="h-3 w-3 mr-1" />Download</Button>
                      </li>
                    ))}
                  </ul>
                )}
                {r.admin_replied_at && (
                  <>
                    <p className="mt-4 text-xs uppercase tracking-wide text-muted-foreground">Revised delivery</p>
                    {r.admin_message && <p className="mt-1 whitespace-pre-line text-sm break-words">{r.admin_message}</p>}
                    {adminFiles.length > 0 && (
                      <ul className="mt-2 space-y-1">
                        {adminFiles.map((f: any, i: number) => (
                          <li key={i} className="grid grid-cols-1 gap-2 rounded-md border border-border p-2 text-sm sm:grid-cols-[minmax(0,1fr)_auto] sm:items-start">
                            <span className="flex min-w-0 flex-1 items-start gap-2 overflow-wrap-anywhere"><FileIcon className="mt-0.5 h-3 w-3 shrink-0" />{f.name}</span>
                            <Button size="sm" variant="outline" className="justify-self-start sm:justify-self-end" onClick={() => downloadFile(f.path, f.name)}><Download className="h-3 w-3 mr-1" />Download</Button>
                          </li>
                        ))}
                      </ul>
                    )}
                    <p className="mt-2 text-xs text-muted-foreground">Delivered {new Date(r.admin_replied_at).toLocaleString()}</p>
                  </>
                )}
                {idx === 0 && canRequest && r.admin_replied_at && (
                  <div className="mt-4 border-t border-border pt-4">
                    <div className="flex items-center justify-between gap-3 flex-wrap">
                      <div>
                        <p className="font-medium text-sm">Request another revision</p>
                        <p className="text-xs text-muted-foreground">
                          {nextIsFree ? "First revision is free." : `${MAX - used} paid revision${MAX - used === 1 ? "" : "s"} left.`}
                        </p>
                      </div>
                      <Button size="sm" variant="outline" className="border-orange-300 bg-orange-500/10 text-orange-700 hover:bg-orange-500/20 hover:text-orange-700 dark:text-orange-300" onClick={toggleRevision}>
                        <RefreshCcw className="mr-1 h-4 w-4" /> {revisionOpen ? "Cancel" : "Request"}
                      </Button>
                    </div>
                    {revisionOpen && (
                      <div className="mt-3 space-y-3">
                        <div>
                          <div className="flex items-center justify-between gap-2 mb-1">
                            <p className="text-xs uppercase tracking-wide text-muted-foreground">What needs to change (required)</p>
                            <span className="text-[11px] text-muted-foreground">
                              {notes.trim().length < 10
                                ? `Need ${10 - notes.trim().length} more character${10 - notes.trim().length === 1 ? "" : "s"} to submit`
                                : `${notes.length} characters`}
                            </span>
                          </div>
                          <Textarea rows={4} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Describe what needs to change." />
                        </div>
                        <div>
                  <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 sm:flex sm:flex-wrap sm:justify-between">
                            <p className="text-xs uppercase tracking-wide text-muted-foreground">Attach files (optional)</p>
                            <input ref={fileRef} type="file" hidden onChange={(e) => pickAdd(e.target.files)} />
                            <Button type="button" size="sm" variant="outline" onClick={() => fileRef.current?.click()} disabled={uploading || revFiles.length > 0}>
                              <Paperclip className="h-4 w-4 mr-1" /> {uploading ? "Uploading…" : "Add file"}
                            </Button>
                          </div>
                          {revFiles.length > 0 && (
                            <ul className="mt-2 space-y-1">
                              {revFiles.map((f, i) => (
                            <li key={i} className="grid grid-cols-1 gap-2 rounded-md border border-border p-2 text-sm sm:grid-cols-[minmax(0,1fr)_auto] sm:items-start">
                              <span className="min-w-0 flex-1 overflow-wrap-anywhere">{f.name}</span>
                              <Button type="button" size="sm" variant="ghost" className="justify-self-start sm:justify-self-end" onClick={() => removeAttach(i)}><Trash2 className="h-4 w-4" /></Button>
                                </li>
                              ))}
                            </ul>
                          )}
                        </div>
                        <Button onClick={submitRevision} disabled={submitting || notes.trim().length < 10}>
                          {submitting ? "Submitting…" : (fee > 0 ? `Pay $${fee} & submit revision` : "Submit free revision")}
                        </Button>
                      </div>
                    )}
                  </div>
                )}
              </Card>
            );
          })}

          <Card className="p-5">
            <h2 className="font-display text-xl">{order.title}</h2>
            {order.brief && <p className="mt-2 whitespace-pre-line text-sm text-muted-foreground">{order.brief}</p>}
            {order.input_text && (
              <div className="mt-4">
                <p className="text-xs uppercase tracking-wide text-muted-foreground">Input text</p>
                <RichTextView html={order.input_text} className="mt-1 max-h-60 overflow-auto rounded-md border border-border bg-secondary/50 p-3 text-sm" />
              </div>
            )}

          </Card>

          {attachmentGroups.length > 0 && (
            <Card className="p-5">
              <h3 className="font-display text-lg">Files you sent</h3>
              <p className="text-sm text-muted-foreground">Everything you attached to this task, listed by category.</p>
              <div className="mt-3 space-y-4">
                {attachmentGroups.map((group) => (
                  <div key={group.field}>
                    <p className="text-xs uppercase tracking-wide text-muted-foreground">
                      {group.label}{group.isMain ? " *" : ""}
                    </p>
                    <ul className="mt-1 space-y-1">
                      {group.items.map((f: any, i: number) => (
                        <li key={i} className="flex min-w-0 items-start gap-2 rounded-md border border-border p-2 text-sm">
                          <FileIcon className="mt-0.5 h-3 w-3 shrink-0 text-muted-foreground" />
                          <span className="min-w-0 flex-1 overflow-wrap-anywhere">
                            {f.name}
                            <span className="text-xs text-muted-foreground">
                              {f.size ? ` · ${(f.size / 1024).toFixed(0)} KB` : ""}
                              {f.durationMinutes ? ` · ${f.durationMinutes} min` : ""}
                              {f.pageCount ? ` · ${f.pageCount} page${f.pageCount === 1 ? "" : "s"}` : ""}
                            </span>
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            </Card>
          )}

          {(orderMessages ?? []).length > 0 && (
            <Card className="p-5">
              <h3 className="font-display text-lg">Messages on this task</h3>
              <p className="text-sm text-muted-foreground">Notes sent by our team along with your task.</p>
              <ul className="mt-3 space-y-3">
                {(orderMessages ?? []).map((m: any) => (
                  <li key={m.id} className="rounded-md border border-border p-3">
                    <p className="text-xs uppercase tracking-wide text-muted-foreground">
                      {m.is_admin ? "Submit Tasks team" : "You"} · {new Date(m.created_at).toLocaleString()}
                    </p>
                    <p className="mt-1 whitespace-pre-line break-words text-sm">{m.body}</p>
                  </li>
                ))}
              </ul>
            </Card>
          )}

          {(order as any).delivery_body && (
            <Card className="p-5">
              <h3 className="font-display text-lg">Delivered work</h3>
              <p className="text-sm text-muted-foreground">Your finished work, ready to download as a formatted file.</p>
              <div className="mt-3 grid grid-cols-1 gap-3 rounded-md border border-border p-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
                <div className="flex min-w-0 items-start gap-3">
                  <FileIcon className="h-4 w-4 shrink-0 text-muted-foreground" />
                  <div className="min-w-0">
                    <p className="overflow-wrap-anywhere text-sm font-medium">{(order as any).title || (order as any).service_name}</p>
                    <p className="text-xs text-muted-foreground">Submit Tasks · PDF</p>
                  </div>
                </div>
                <Button
                  type="button"
                  size="sm"
                  className="justify-self-start bg-red-600 text-white hover:bg-red-700 sm:justify-self-end"
                  disabled={downloadingDelivery}
                  onClick={async () => {
                     const downloadTarget = preparePdfDownload();
                    setDownloadingDelivery(true);
                    try {
                       await generateDeliverablePdf(order as any, undefined, downloadTarget);
                      toast.success("Download started");
                    } catch (e: any) {
                       downloadTarget?.close();
                      toast.error(e?.message ?? "Could not download the file");
                    } finally {
                      setDownloadingDelivery(false);
                    }
                  }}
                >
                  <Download className="mr-1 h-4 w-4" /> {downloadingDelivery ? "Preparing file..." : "Download file"}
                </Button>
              </div>
            </Card>
          )}


          {deliverables.length > 0 && (
            <Card className="p-5">
              <h3 className="font-display text-lg">Delivered files</h3>
              <p className="text-sm text-muted-foreground">Files submitted by the team for this task.</p>
              <ul className="mt-3 space-y-2">
                {deliverables.map((f, i) => (
                    <li key={i} className="grid grid-cols-1 gap-3 rounded-md border border-border p-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-start">
                      <div className="flex min-w-0 items-start gap-3">
                      <FileIcon className="h-4 w-4 shrink-0 text-muted-foreground" />
                        <div className="min-w-0 flex-1">
                          <p className="overflow-wrap-anywhere text-sm">{f.name}</p>
                          <p className="overflow-wrap-anywhere text-xs text-muted-foreground">{f.mime ?? "file"}{f.size ? ` · ${(f.size / 1024).toFixed(0)} KB` : ""}</p>
                      </div>
                    </div>
                      <Button size="sm" className="justify-self-start bg-red-600 text-white hover:bg-red-700 sm:justify-self-end" onClick={() => downloadFile(f.path, f.name)}>
                       <Download className="h-4 w-4 mr-1" /> Download
                     </Button>
                  </li>
                ))}
              </ul>
            </Card>
          )}

          {order.status === "revision_requested" && (
            <Card className="p-5">
              <h3 className="font-display text-lg">Revision in progress</h3>
              <p className="text-sm text-muted-foreground">Your revision request has been received. You'll be notified when it's delivered.</p>
            </Card>
          )}

          {canRequest && revs.length === 0 && (
            <Card className="p-5">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="font-display text-lg">Request Revision</h3>
                  <p className="text-sm text-muted-foreground">
                    {nextIsFree
                      ? `First revision is free.`
                      : `${MAX - used} paid revision${MAX - used === 1 ? "" : "s"} left.`}
                  </p>
                </div>
                <Button variant="outline" className="border-orange-300 bg-orange-500/10 text-orange-700 hover:bg-orange-500/20 hover:text-orange-700 dark:text-orange-300" onClick={toggleRevision}><RefreshCcw className="mr-1 h-4 w-4" /> Request</Button>
              </div>
              {windowNoticeBlock}
              {revisionOpen && (
                <div className="mt-4 space-y-3">
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <p className="text-xs uppercase tracking-wide text-muted-foreground">What needs to change (required)</p>
                      <span className="text-[11px] text-muted-foreground">
                        {notes.trim().length < 10
                          ? `Need ${10 - notes.trim().length} more character${10 - notes.trim().length === 1 ? "" : "s"} to submit`
                          : `${notes.length} characters`}
                      </span>
                    </div>
                    <Textarea rows={4} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Describe what needs to change." />
                  </div>
                  <div>
                    <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 sm:flex sm:flex-wrap sm:justify-between">
                      <p className="text-xs uppercase tracking-wide text-muted-foreground">Attach files (optional)</p>
                       <input ref={fileRef} type="file" hidden onChange={(e) => pickAdd(e.target.files)} />
                       <Button type="button" size="sm" variant="outline" onClick={() => fileRef.current?.click()} disabled={uploading || revFiles.length > 0}>
                        <Paperclip className="h-4 w-4 mr-1" /> {uploading ? "Uploading…" : "Add file"}
                      </Button>
                    </div>
                    {revFiles.length > 0 && (
                      <ul className="mt-2 space-y-1">
                        {revFiles.map((f, i) => (
                            <li key={i} className="grid grid-cols-1 gap-2 rounded-md border border-border p-2 text-sm sm:grid-cols-[minmax(0,1fr)_auto] sm:items-start">
                              <span className="min-w-0 overflow-wrap-anywhere">{f.name}</span>
                              <Button type="button" size="sm" variant="ghost" className="justify-self-start sm:justify-self-end" onClick={() => removeAttach(i)}><Trash2 className="h-4 w-4" /></Button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                  <Button onClick={submitRevision} disabled={submitting || notes.trim().length < 10}>
                    {submitting ? "Submitting…" : (fee > 0 ? `Pay $${fee} & submit revision` : "Submit free revision")}
                  </Button>
                </div>
              )}
            </Card>
          )}
          {order.status === "completed" && used >= MAX && (
            <p className="text-sm text-muted-foreground">You have used all {MAX} allowed revisions on this order.</p>
          )}
        </div>

        <aside className="space-y-3">
          <Card className="p-5 space-y-2 text-sm">
            <Row k="Price" v={formatUsd(Number(order.price))} />
            <Row k="Pricing" v={`${formatUsd(Number(order.unit_price))} ${PRICING_LABEL[model]}`} />
            {model !== "per_project" && <Row k="Quantity" v={Number(order.quantity).toLocaleString()} />}
            <Row k="Delivery" v={`${order.delivery_days} days`} />
            <Row k="Expected" v={formatLongDate(originalExpected(order as any))} />
            {extensionDates(order as any).map((d, i, arr) => (
              <Row key={i} k={arr.length > 1 ? `Extended (${i + 1})` : "Extended"} v={formatLongDate(d)} />
            ))}
            {orderStatus === "completed" && (
              <Row k="Delivered" v={formatLongDate(new Date((order as any).completed_at ?? (order as any).updated_at ?? order.created_at))} />
            )}
            <Row k="Placed" v={new Date(order.created_at).toLocaleString()} />
            <Row k="Revisions used" v={`${used} / ${MAX}`} />
          </Card>
        </aside>
      </div>
    </AppShell>
  );
}

function Row({ k, v }: { k: string; v: React.ReactNode }) {
  return <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-3"><span className="text-muted-foreground">{k}</span><span className="min-w-0 text-right break-words">{v}</span></div>;
}
