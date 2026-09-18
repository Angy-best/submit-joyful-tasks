import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { adminOrderDetail, adminSignedUrl, adminSendOrderMessage, adminRejectOrder, listOrderRevisions, adminSubmitRevision } from "@/lib/admin.functions";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { supabase } from "@/integrations/supabase/client";
import { formatUsd, formatLongDate, PRICING_LABEL, type PricingModel } from "@/lib/pricing";
import { RichTextView, RichTextEditor, richTextToPlain, sanitizeRichText } from "@/components/RichTextEditor";
import { generateDeliverablePdf } from "@/lib/deliverable";
import { preparePdfDownload, saveDownloadUrl } from "@/lib/pdf-download";
import { ArrowLeft, Download, File as FileIcon, Paperclip, Trash2, RefreshCcw, XCircle, Copy } from "lucide-react";
import { groupAttachments } from "@/lib/attachment-groups";
import { sourceFor } from "@/lib/service-rules";

import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/admin/orders_/$id")({
  component: AdminOrderDetail,
});



type AdminFile = { name: string; path: string; size?: number; mime?: string };

function InputTextCard({ html, title, code }: { html: string; title: string; code: string }) {
  const plain = richTextToPlain(html);
  async function copy() {
    try {
      await navigator.clipboard.writeText(plain);
      toast.success("Input text copied");
    } catch {
      toast.error("Could not copy");
    }
  }
  function download() {
    const blob = new Blob([plain], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${code || "order"}-${title.replace(/[^a-z0-9]+/gi, "-").slice(0, 40) || "input"}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  }
  return (
    <Card className="p-5">
      <p className="text-xs uppercase tracking-wide text-muted-foreground">Input text</p>
      <RichTextView html={html} className="mt-2 max-h-96 overflow-auto rounded-md border border-border bg-secondary/50 p-3 text-sm" />
      <div className="mt-3 flex items-center justify-between gap-2">
        <Button variant="outline" size="sm" onClick={download}>
          <Download className="mr-2 h-4 w-4" /> Download
        </Button>
        <Button variant="outline" size="sm" onClick={copy}>
          <Copy className="mr-2 h-4 w-4" /> Copy
        </Button>
      </div>
    </Card>
  );
}


function AdminOrderDetail() {
  const { id } = Route.useParams();
  const detail = useServerFn(adminOrderDetail);
  const sign = useServerFn(adminSignedUrl);
  const send = useServerFn(adminSendOrderMessage);
  
  const reject = useServerFn(adminRejectOrder);
  const qc = useQueryClient();

  const [fromNotifs, setFromNotifs] = useState(false);
  useEffect(() => {
    try { setFromNotifs(new URLSearchParams(window.location.search).get("from") === "notifications"); } catch {}
  }, []);

  const [rejectConfirmOpen, setRejectConfirmOpen] = useState(false);
  const [rejectOpen, setRejectOpen] = useState(false);
  const [rejectReason, setRejectReason] = useState("");
  const [rejecting, setRejecting] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 60_000); return () => clearInterval(t); }, []);

  const { data } = useQuery({ queryKey: ["admin-order", id], queryFn: () => detail({ data: { orderId: id } }) });
  const listRevs = useServerFn(listOrderRevisions);
  const submitRev = useServerFn(adminSubmitRevision);
  const { data: revisions } = useQuery({ queryKey: ["admin-order-revisions", id], queryFn: () => listRevs({ data: { orderId: id } }) });
  // Used only to mark which attached file is the compulsory one for this task.
  const serviceId = (data as any)?.order?.service_id as string | undefined;
  const { data: orderService } = useQuery({
    queryKey: ["admin-order-service", serviceId],
    enabled: !!serviceId,
    queryFn: async () => {
      const { data: row } = await supabase.from("services").select("*").eq("id", serviceId!).maybeSingle();
      return row;
    },
  });

  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [bodyFile, setBodyFile] = useState("");
  const [customerUrl, setCustomerUrl] = useState("");
  const [category, setCategory] = useState("");
  const [color, setColor] = useState("#3b82f6");
  const [adminFiles, setAdminFiles] = useState<AdminFile[]>([]);
  const [uploading, setUploading] = useState(false);
  const [sending, setSending] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const replaceRef = useRef<HTMLInputElement>(null);
  const [replaceIdx, setReplaceIdx] = useState<number | null>(null);

  async function download(path: string, name?: string) {
    const downloadTarget = preparePdfDownload();
    try {
      const { url } = await sign({ data: { path } });
      await saveDownloadUrl(url, name, downloadTarget);
    } catch (e: any) {
      downloadTarget?.close();
      toast.error(e?.message ?? "Failed");
    }
  }

  async function uploadTo(file: File): Promise<AdminFile | null> {
    const { data: auth } = await supabase.auth.getUser();
    const uid = auth.user?.id ?? "admin";
    const path = `${uid}/admin-messages/${id}/${Date.now()}-${file.name}`;
    const { error } = await supabase.storage.from("order-uploads").upload(path, file, { upsert: false, contentType: file.type });
    if (error) { toast.error(error.message); return null; }
    return { name: file.name, path, size: file.size, mime: file.type };
  }

  async function pickAdd(files: FileList | null) {
    if (!files || files.length === 0) return;
    setUploading(true);
    try {
      const uploaded = await Promise.all(Array.from(files).map(uploadTo));
      setAdminFiles((prev) => [...prev, ...uploaded.filter(Boolean) as AdminFile[]]);
    } finally { setUploading(false); if (fileRef.current) fileRef.current.value = ""; }
  }

  async function replace(files: FileList | null) {
    if (replaceIdx == null || !files || files.length === 0) return;
    setUploading(true);
    try {
      const idx = replaceIdx;
      const old = adminFiles[idx];
      if (old?.path) await supabase.storage.from("order-uploads").remove([old.path]).catch(() => {});
      const nf = await uploadTo(files[0]);
      if (nf) setAdminFiles((prev) => prev.map((x, i) => i === idx ? nf : x));
    } finally { setUploading(false); setReplaceIdx(null); if (replaceRef.current) replaceRef.current.value = ""; }
  }

  async function removeFile(idx: number) {
    const f = adminFiles[idx];
    if (f?.path) await supabase.storage.from("order-uploads").remove([f.path]).catch(() => {});
    setAdminFiles((prev) => prev.filter((_, i) => i !== idx));
  }

  async function submitMsg(e: React.FormEvent) {
    e.preventDefault();
    const hasBodyFile = richTextToPlain(bodyFile).trim().length > 0;
    if (!body.trim() && adminFiles.length === 0 && !hasBodyFile) { toast.error("Add a message, a body file, or attach a file"); return; }
    setSending(true);
    try {
      await send({ data: { orderId: id, subject: subject || undefined, body: body || "(submitted)", customerUrl: customerUrl.trim() || undefined, bodyFile: hasBodyFile ? sanitizeRichText(bodyFile) : undefined, category: category || undefined, color: color || undefined, files: adminFiles } });
      toast.success(adminFiles.length > 0 || hasBodyFile ? "Task submitted" : "Message sent");
      setSubject(""); setBody(""); setBodyFile(""); setCustomerUrl(""); setCategory(""); setAdminFiles([]);
      qc.invalidateQueries({ queryKey: ["admin-order", id] });
    } catch (err: any) { toast.error(err?.message ?? "Failed"); }
    finally { setSending(false); }
  }




  if (!data) return <p className="text-sm text-muted-foreground">Loading…</p>;
  const o = data.order;
  const p = data.profile;
  const attachments: any[] = Array.isArray(o.attachments) ? o.attachments : [];
  const attachmentGroups = groupAttachments(attachments, orderService ? sourceFor(orderService as any) : null);
  const completedFiles: any[] = Array.isArray((o as any).completed_files) ? (o as any).completed_files : [];
  const model = o.pricing_model as PricingModel;
  const isCompleted = (o.status as string) === "completed";
  const isRejected = (o.status as string) === "rejected";
  const isCancelled = (o.status as string) === "cancelled";
  const isClosed = isRejected || isCancelled;
  

  async function submitReject() {
    if (!rejectReason.trim()) { toast.error("Please enter a reason"); return; }
    setRejecting(true);
    try {
      await reject({ data: { orderId: id, reason: rejectReason.trim() } });
      toast.success("Order rejected successfully");
      setRejectOpen(false); setRejectReason("");
      qc.invalidateQueries({ queryKey: ["admin-order", id] });
      qc.invalidateQueries({ queryKey: ["admin-orders"] });
    } catch (e: any) { toast.error(e?.message ?? "Failed"); }
    finally { setRejecting(false); }
  }

  return (
    <div className="space-y-6">
      <Link to={fromNotifs ? "/admin/notifications" : "/admin/orders"} className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="h-3 w-3" /> {fromNotifs ? "Back to notifications" : "All orders"}
      </Link>

      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs uppercase tracking-wide text-muted-foreground">{o.category}</p>
          <h1 className="break-words font-display text-3xl">{o.service_name}</h1>
          <p className="break-words text-sm font-mono text-muted-foreground">{o.order_code}</p>
        </div>
        <div className="flex items-center gap-2">
          {!isClosed && !isCompleted && (
            <Button variant="destructive" size="sm" onClick={() => setRejectConfirmOpen(true)}>
              <XCircle className="h-4 w-4 mr-1" /> Reject order
            </Button>
          )}
        </div>
      </div>


      {/* Countdown */}
      {!["completed","rejected","cancelled"].includes(o.status as string) && (
        <Card className="p-4">
          <p className="text-xs uppercase tracking-wide text-muted-foreground">Time to submit</p>
          <p className="mt-1 text-lg font-semibold">{formatCountdown(new Date(o.expected_delivery).getTime() - now)}</p>
          <p className="text-xs text-muted-foreground">Due {formatLongDate(new Date(o.expected_delivery))}</p>
        </Card>
      )}

      <Dialog open={rejectConfirmOpen} onOpenChange={setRejectConfirmOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Are you sure you want to reject this order?</DialogTitle></DialogHeader>
          <p className="text-sm text-muted-foreground">You will be asked for a rejection reason next. The customer will be refunded ${Number(o.price || 0).toFixed(2)}.</p>
          <DialogFooter>
            <Button variant="outline" onClick={() => setRejectConfirmOpen(false)}>No</Button>
            <Button variant="destructive" onClick={() => { setRejectConfirmOpen(false); setRejectOpen(true); }}>Yes</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={rejectOpen} onOpenChange={setRejectOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reason for rejection</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">The customer will be refunded ${Number(o.price || 0).toFixed(2)} to their wallet and receive this reason.</p>
          <div>
            <Label>Reason (message body)</Label>
            <Textarea rows={5} value={rejectReason} onChange={(e) => setRejectReason(e.target.value)} placeholder="Explain why this order is being rejected…" />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setRejectOpen(false)}>Cancel</Button>
            <Button variant="destructive" onClick={submitReject} disabled={rejecting}>{rejecting ? "Rejecting…" : "Reject & refund"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
        <div className="space-y-4">
          <Card className="p-5">
            <p className="text-xs uppercase tracking-wide text-muted-foreground">Customer</p>
            {p ? (
              <Link to="/admin/users/$id" params={{ id: p.id }} className="break-words font-medium hover:underline">
                {p.first_name} {p.last_name}<span className="text-xs text-muted-foreground"> · {(p as any).email ?? "Not set"} · {p.user_code}</span>
              </Link>
            ) : <p className="text-sm text-muted-foreground">Not set</p>}
          </Card>

          <Card className="p-5">
            <h3 className="break-words font-display text-lg">{o.title}</h3>
            {o.brief && <p className="mt-2 whitespace-pre-line break-words text-sm text-muted-foreground">{o.brief}</p>}
          </Card>

          {o.input_text && <InputTextCard html={o.input_text} title={o.title} code={o.order_code} />}


          <Card className="p-5">
            <h3 className="font-display text-lg mb-3">Customer attachments</h3>
            {attachments.length === 0 && <p className="text-sm text-muted-foreground">None.</p>}
            <div className="space-y-4">
              {attachmentGroups.map((group) => (
                <div key={group.field}>
                  <p className="text-xs uppercase tracking-wide text-muted-foreground">
                    {group.isMain ? `Main file * · ${group.label}` : group.label}
                  </p>
                  <ul className="mt-1 space-y-2">
                    {group.items.map((a: any, i: number) => (
                      <li key={i} className="grid grid-cols-1 gap-3 rounded-md border border-border p-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-start">
                        <div className="flex min-w-0 items-start gap-3">
                          <FileIcon className="h-4 w-4 shrink-0 text-muted-foreground" />
                          <div className="min-w-0 flex-1">
                            <p className="overflow-wrap-anywhere text-sm">{a.name}</p>
                            <p className="overflow-wrap-anywhere text-xs text-muted-foreground">{a.mime ?? "file"}{a.size ? ` · ${(a.size / 1024).toFixed(0)} KB` : ""}</p>
                          </div>
                        </div>
                        <Button size="sm" variant="outline" className="justify-self-start sm:justify-self-end" onClick={() => download(a.path, a.name)}>
                          <Download className="h-4 w-4 mr-1" /> Download
                        </Button>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </Card>

          {/* Revision requests — newest first, on top */}
          {(revisions ?? []).length > 0 && (
            <>
              {[...(revisions ?? [])].reverse().map((r: any, idx: number) => {
                const total = (revisions ?? []).length;
                const number = total - idx;
                const userFiles: any[] = Array.isArray(r.attachments) ? r.attachments : [];
                const adminFilesArr: any[] = Array.isArray(r.admin_files) ? r.admin_files : [];
                const pending = !r.admin_replied_at;
                return (
                  <Card key={r.id} className={`p-5 ${pending ? "border-orange-500/40" : ""}`}>
                    <div className="flex items-center justify-between">
                      <div>
                        <span className="inline-block rounded-full bg-orange-500/15 px-2 py-0.5 text-[10px] font-medium text-orange-600 dark:text-orange-400">Revision Requested #{number}</span>
                        <p className="text-xs text-muted-foreground mt-1">{new Date(r.created_at).toLocaleString()}</p>
                      </div>
                      {r.admin_replied_at && (
                        <span className="inline-block rounded-full bg-green-500/15 px-2 py-0.5 text-[10px] font-medium text-green-600 dark:text-green-400">Delivered</span>
                      )}
                    </div>
                    <p className="mt-3 text-xs uppercase tracking-wide text-muted-foreground">Customer request</p>
                    <p className="mt-1 whitespace-pre-line break-words text-sm">{r.notes}</p>
                    {userFiles.length > 0 && (
                      <ul className="mt-2 space-y-1">
                        {userFiles.map((f, i) => (
                          <li key={i} className="grid grid-cols-1 gap-2 rounded-md border border-border p-2 text-sm sm:grid-cols-[minmax(0,1fr)_auto] sm:items-start">
                            <span className="flex min-w-0 items-start gap-2 overflow-wrap-anywhere"><FileIcon className="mt-0.5 h-3 w-3 shrink-0" />{f.name}</span>
                            <Button size="sm" variant="outline" className="justify-self-start sm:justify-self-end" onClick={() => download(f.path, f.name)}><Download className="h-3 w-3 mr-1" />Download</Button>
                          </li>
                        ))}
                      </ul>
                    )}
                    {r.admin_replied_at ? (
                      <>
                        <p className="mt-4 text-xs uppercase tracking-wide text-muted-foreground">Your submission</p>
                        {r.admin_message && <p className="mt-1 whitespace-pre-line break-words text-sm">{r.admin_message}</p>}
                        {adminFilesArr.length > 0 && (
                          <ul className="mt-2 space-y-1">
                            {adminFilesArr.map((f, i) => (
                              <li key={i} className="grid grid-cols-1 gap-2 rounded-md border border-border p-2 text-sm sm:grid-cols-[minmax(0,1fr)_auto] sm:items-start">
                                <span className="flex min-w-0 items-start gap-2 overflow-wrap-anywhere"><FileIcon className="mt-0.5 h-3 w-3 shrink-0" />{f.name}</span>
                                <Button size="sm" variant="outline" className="justify-self-start sm:justify-self-end" onClick={() => download(f.path, f.name)}><Download className="h-3 w-3 mr-1" />Download</Button>
                              </li>
                            ))}
                          </ul>
                        )}
                        <p className="mt-2 text-xs text-muted-foreground">Delivered {new Date(r.admin_replied_at).toLocaleString()}</p>
                      </>
                    ) : !isClosed ? (
                      <RevisionSubmitForm
                        orderId={id}
                        revisionId={r.id}
                        onSubmitted={() => { qc.invalidateQueries({ queryKey: ["admin-order", id] }); qc.invalidateQueries({ queryKey: ["admin-order-revisions", id] }); qc.invalidateQueries({ queryKey: ["admin-orders"] }); }}
                        submitRev={submitRev}
                      />
                    ) : null}
                  </Card>
                );
              })}
            </>
          )}

          {/* Previously submitted deliverables — shown alongside pending/delivered revisions so admin can see original context */}
          {!isCompleted && !isClosed && (revisions ?? []).length > 0 && (completedFiles.length > 0 || (Array.isArray(data.messages) && data.messages.some((m: any) => m.is_admin))) && (
            <Card className="p-5">
              <h3 className="font-display text-lg">Previously submitted</h3>
              <p className="text-sm text-muted-foreground">Original delivery for reference.</p>
              {completedFiles.length > 0 && (
                <ul className="mt-3 space-y-2">
                  {completedFiles.map((f, i) => (
                    <li key={i} className="grid grid-cols-1 gap-3 rounded-md border border-border p-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-start">
                      <div className="flex min-w-0 flex-1 items-start gap-3">
                        <FileIcon className="h-4 w-4 shrink-0 text-muted-foreground" />
                        <div className="min-w-0 flex-1">
                          <p className="overflow-wrap-anywhere text-sm">{f.name}</p>
                          <p className="overflow-wrap-anywhere text-xs text-muted-foreground">{f.mime ?? "file"}{f.size ? ` · ${(f.size / 1024).toFixed(0)} KB` : ""}</p>
                        </div>
                      </div>
                      <Button size="sm" variant="outline" className="justify-self-start sm:justify-self-end" onClick={() => download(f.path, f.name)}>
                        <Download className="h-4 w-4 mr-1" /> Download
                      </Button>
                    </li>
                  ))}
                </ul>
              )}
              {Array.isArray(data.messages) && data.messages.filter((m: any) => m.is_admin).length > 0 && (
                <div className="mt-4">
                  <p className="text-xs uppercase tracking-wide text-muted-foreground">Message sent with submission</p>
                  <ul className="mt-2 space-y-2">
                    {data.messages.filter((m: any) => m.is_admin).map((m: any) => (
                      <li key={m.id} className="rounded-md border border-border p-3 text-sm whitespace-pre-line break-words">
                        <p className="text-xs text-muted-foreground mb-1">{new Date(m.created_at).toLocaleString()}</p>
                        {m.body}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </Card>
          )}



          {isClosed ? (
            <Card className="p-5 select-none opacity-90">
              <div className="inline-block rounded-full bg-red-500/15 px-2 py-0.5 text-[10px] font-medium text-red-600 dark:text-red-400">{isCancelled ? "Cancelled" : "Rejected"}</div>
              <h3 className="mt-2 font-display text-lg">Order {isCancelled ? "cancelled" : "rejected"}</h3>
              <p className="text-sm text-muted-foreground">This order is read-only. No files, messages, attachments, or revisions can be sent.</p>
              {isRejected && (o as any).rejection_reason && (
                <div className="mt-3 rounded-md border border-red-500/30 bg-red-500/10 p-3">
                  <p className="text-xs uppercase tracking-wide text-red-600 dark:text-red-400">Reason</p>
                  <p className="mt-1 whitespace-pre-line break-words text-sm">{(o as any).rejection_reason}</p>
                </div>
              )}
            </Card>
          ) : isCompleted ? (
            <Card className="p-5">
              <h3 className="font-display text-lg">Submitted deliverables</h3>
              <p className="text-sm text-muted-foreground">This task has been submitted and marked completed.</p>
              {(o as any).delivery_body && (
                <div className="mt-4 grid grid-cols-1 gap-3 rounded-md border border-border p-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
                  <div className="flex min-w-0 items-start gap-3">
                    <FileIcon className="h-4 w-4 shrink-0 text-muted-foreground" />
                    <div className="min-w-0">
                      <p className="overflow-wrap-anywhere text-sm font-medium">{(o as any).title || (o as any).service_name}</p>
                      <p className="text-xs text-muted-foreground">Submit Tasks · PDF</p>
                    </div>
                  </div>
                  <Button
                    size="sm"
                    className="justify-self-start bg-red-600 text-white hover:bg-red-700 sm:justify-self-end"
                    onClick={async () => {
                      const downloadTarget = preparePdfDownload();
                      try {
                        await generateDeliverablePdf({ ...(o as any), delivery_body: (o as any).delivery_body }, p ? `${p.first_name ?? ""} ${p.last_name ?? ""}`.trim() : undefined, downloadTarget);
                      } catch (e: any) {
                        downloadTarget?.close();
                        toast.error(e?.message ?? "Could not build the file");
                      }
                    }}
                  >
                    <Download className="h-4 w-4 mr-1" /> Download file
                  </Button>
                </div>
              )}

              {completedFiles.length === 0 ? (
                !(o as any).delivery_body && <p className="mt-3 text-sm text-muted-foreground">No files were attached to the submission.</p>
              ) : (
                <ul className="mt-3 space-y-2">
                  {completedFiles.map((f, i) => (
                    <li key={i} className="grid grid-cols-1 gap-3 rounded-md border border-border p-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-start">
                      <div className="flex min-w-0 items-start gap-3">
                        <FileIcon className="h-4 w-4 shrink-0 text-muted-foreground" />
                        <div className="min-w-0 flex-1">
                          <p className="overflow-wrap-anywhere text-sm">{f.name}</p>
                          <p className="overflow-wrap-anywhere text-xs text-muted-foreground">{f.mime ?? "file"}{f.size ? ` · ${(f.size / 1024).toFixed(0)} KB` : ""}</p>
                        </div>
                      </div>
                      <Button size="sm" variant="outline" className="justify-self-start sm:justify-self-end" onClick={() => download(f.path, f.name)}>
                        <Download className="h-4 w-4 mr-1" /> Download
                      </Button>
                    </li>
                  ))}
                </ul>
              )}
              {Array.isArray(data.messages) && data.messages.filter((m: any) => m.is_admin).length > 0 && (
                <div className="mt-4">
                  <p className="text-xs uppercase tracking-wide text-muted-foreground">Message sent with submission</p>
                  <ul className="mt-2 space-y-2">
                    {data.messages.filter((m: any) => m.is_admin).map((m: any) => (
                      <li key={m.id} className="rounded-md border border-border p-3 text-sm whitespace-pre-line">
                        <p className="text-xs text-muted-foreground mb-1">{new Date(m.created_at).toLocaleString()}</p>
                        {m.body}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </Card>
          ) : (
          <Card className="p-5">
            <h3 className="font-display text-lg">Submit Task</h3>
              <p className="text-sm text-muted-foreground">Deliver the work with attached files, or paste and format it in the body file below. Either one completes the task.</p>
            <form onSubmit={submitMsg} className="mt-4 space-y-3">
              <div>
                <Label>Message</Label>
                <Textarea rows={5} value={body} onChange={(e) => setBody(e.target.value)} placeholder="Notes for the customer (optional if files or a body file are added)…" />
              </div>

              <div>
                <Label htmlFor="customer-url">Customer URL (optional)</Label>
                <Input id="customer-url" type="url" value={customerUrl} onChange={(event) => setCustomerUrl(event.target.value)} placeholder="https://example.com/page" />
              </div>

              <div>
                <Label>Body file</Label>
                <p className="mb-1 text-xs text-muted-foreground">Paste the finished work here and format it. The customer downloads it as a branded Submit Tasks file.</p>
                <RichTextEditor value={bodyFile} onChange={setBodyFile} placeholder="Paste the delivered work here…" minHeight={220} autoSaveKey={`admin-delivery-${id}`} />
              </div>



              <div>
                <div className="flex items-center justify-between">
                  <Label>Attachments</Label>
                  <div className="flex gap-2">
                    <input ref={fileRef} type="file" multiple hidden onChange={(e) => pickAdd(e.target.files)} />
                    <input ref={replaceRef} type="file" hidden onChange={(e) => replace(e.target.files)} />
                    <Button type="button" size="sm" variant="outline" onClick={() => fileRef.current?.click()} disabled={uploading}>
                      <Paperclip className="h-4 w-4 mr-1" /> {uploading ? "Uploading…" : "Add file"}
                    </Button>
                  </div>
                </div>
                {adminFiles.length > 0 && (
                  <ul className="mt-2 space-y-2">
                    {adminFiles.map((f, i) => (
                      <li key={i} className="grid grid-cols-1 gap-2 rounded-md border border-border p-2 text-sm sm:grid-cols-[minmax(0,1fr)_auto] sm:items-start">
                        <span className="min-w-0 overflow-wrap-anywhere">{f.name}</span>
                        <div className="flex flex-wrap gap-1 sm:justify-end">
                          <Button type="button" size="sm" variant="ghost" onClick={() => { setReplaceIdx(i); replaceRef.current?.click(); }}>
                            <RefreshCcw className="h-4 w-4" />
                          </Button>
                          <Button type="button" size="sm" variant="ghost" onClick={() => removeFile(i)}>
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="flex justify-end">
                <Button type="submit" disabled={sending}>{sending ? "Submitting…" : "Submit Task"}</Button>
              </div>
            </form>
          </Card>
          )}
        </div>

        <aside className="space-y-3">
          <Card className="p-5 space-y-2 text-sm">
            <Row k="Price" v={formatUsd(Number(o.price))} />
            <Row k="Pricing" v={`${formatUsd(Number(o.unit_price))} ${PRICING_LABEL[model]}`} />
            {model !== "per_project" && <Row k="Quantity" v={Number(o.quantity).toLocaleString()} />}
            <Row k="Delivery" v={`${o.delivery_days} days`} />
            <Row k="Expected" v={formatLongDate(new Date(o.expected_delivery))} />
            <Row k="Placed" v={new Date(o.created_at).toLocaleString()} />
          </Card>
        </aside>
      </div>
    </div>
  );
}

function Row({ k, v }: { k: string; v: React.ReactNode }) {
  return <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-3"><span className="text-muted-foreground">{k}</span><span className="min-w-0 text-right break-words">{v}</span></div>;
}

function formatCountdown(ms: number) {
  if (ms <= 0) return "Overdue";
  const totalMin = Math.floor(ms / 60000);
  const days = Math.floor(totalMin / (60 * 24));
  const hours = Math.floor((totalMin % (60 * 24)) / 60);
  const mins = totalMin % 60;
  return `${days}d ${hours}h ${mins}m remaining`;
}

function RevisionSubmitForm({ orderId, revisionId, onSubmitted, submitRev }: { orderId: string; revisionId: string; onSubmitted: () => void; submitRev: (args: any) => Promise<any> }) {
  const [message, setMessage] = useState("");
  const [files, setFiles] = useState<AdminFile[]>([]);
  const [uploading, setUploading] = useState(false);
  const [sending, setSending] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  async function uploadTo(file: File): Promise<AdminFile | null> {
    const { data: auth } = await supabase.auth.getUser();
    const uid = auth.user?.id ?? "admin";
    const path = `${uid}/admin-revisions/${orderId}/${revisionId}/${Date.now()}-${file.name}`;
    const { error } = await supabase.storage.from("order-uploads").upload(path, file, { upsert: false, contentType: file.type });
    if (error) { toast.error(error.message); return null; }
    return { name: file.name, path, size: file.size, mime: file.type };
  }
  async function pickAdd(list: FileList | null) {
    if (!list || list.length === 0) return;
    setUploading(true);
    try {
      const up = await Promise.all(Array.from(list).map(uploadTo));
      setFiles((prev) => [...prev, ...up.filter(Boolean) as AdminFile[]]);
    } finally { setUploading(false); if (inputRef.current) inputRef.current.value = ""; }
  }
  async function removeAt(idx: number) {
    const f = files[idx];
    if (f?.path) await supabase.storage.from("order-uploads").remove([f.path]).catch(() => {});
    setFiles((prev) => prev.filter((_, i) => i !== idx));
  }
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!message.trim() && files.length === 0) { toast.error("Add a message or attach a file"); return; }
    setSending(true);
    try {
      await submitRev({ data: { revisionId, message: message.trim() || undefined, files } });
      toast.success("Revision submitted");
      setMessage(""); setFiles([]);
      onSubmitted();
    } catch (err: any) { toast.error(err?.message ?? "Failed"); }
    finally { setSending(false); }
  }

  return (
    <form onSubmit={submit} className="mt-4 space-y-3 border-t border-border pt-4">
      <p className="text-xs uppercase tracking-wide text-muted-foreground">Submit revision</p>
      <Textarea rows={4} value={message} onChange={(e) => setMessage(e.target.value)} placeholder="Notes for the customer…" />
      <div>
        <div className="flex items-center justify-between">
          <Label>Attachments</Label>
          <input ref={inputRef} type="file" multiple hidden onChange={(e) => pickAdd(e.target.files)} />
          <Button type="button" size="sm" variant="outline" onClick={() => inputRef.current?.click()} disabled={uploading}>
            <Paperclip className="h-4 w-4 mr-1" /> {uploading ? "Uploading…" : "Add file"}
          </Button>
        </div>
        {files.length > 0 && (
          <ul className="mt-2 space-y-2">
            {files.map((f, i) => (
              <li key={i} className="grid grid-cols-1 gap-2 rounded-md border border-border p-2 text-sm sm:grid-cols-[minmax(0,1fr)_auto] sm:items-start">
                <span className="min-w-0 overflow-wrap-anywhere">{f.name}</span>
                <Button type="button" size="sm" variant="ghost" className="justify-self-start sm:justify-self-end" onClick={() => removeAt(i)}><Trash2 className="h-4 w-4" /></Button>
              </li>
            ))}
          </ul>
        )}
      </div>
      <div className="flex justify-end">
        <Button type="submit" disabled={sending}>{sending ? "Submitting…" : "Submit revision task"}</Button>
      </div>
    </form>
  );
}
