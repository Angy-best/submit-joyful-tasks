import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { SearchableSelect } from "@/components/SearchableSelect";
import { toast } from "sonner";
import { broadcastMessage, listUsersForBroadcast } from "@/lib/messages.functions";
import { adminListAds, adminCreateAd, adminToggleAd, adminDeleteAd } from "@/lib/popup-ads.functions";
import { listServicesForAd } from "@/lib/security.functions";
import { supabase } from "@/integrations/supabase/client";
import { Trash2, Power, Upload, X } from "lucide-react";
import { AttachmentPicker, type Attachment } from "@/components/AttachmentPicker";

export const Route = createFileRoute("/_authenticated/admin/broadcast")({
  head: () => ({ meta: [{ title: "Messages · Admin" }, { name: "robots", content: "noindex" }] }),
  component: BroadcastPage,
});

function BroadcastPage() {
  return (
    <div className="space-y-8">
      <MessageBroadcastCard />
      <PopupAdsCard />
    </div>
  );
}

function MessageBroadcastCard() {
  const send = useServerFn(broadcastMessage);
  const fetchUsers = useServerFn(listUsersForBroadcast);
  const { data: users } = useQuery({ queryKey: ["broadcast-users"], queryFn: () => fetchUsers() });

  const [target, setTarget] = useState<"all" | "specific">("all");
  const [selected, setSelected] = useState<string[]>([]);
  const [search, setSearch] = useState("");
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [category, setCategory] = useState("");
  const [color, setColor] = useState("#3b82f6");
  const [ctaLabel, setCtaLabel] = useState("");
  const [ctaHref, setCtaHref] = useState("");
  const [userUrl, setUserUrl] = useState("");
  const [files, setFiles] = useState<Attachment[]>([]);
  const [busy, setBusy] = useState(false);

  const filtered = (users ?? []).filter((u: any) => {
    if (!search) return true;
    const q = search.toLowerCase();
    return (
      (u.email ?? "").toLowerCase().includes(q) ||
      (u.user_code ?? "").toLowerCase().includes(q) ||
      `${u.first_name ?? ""} ${u.last_name ?? ""}`.toLowerCase().includes(q)
    );
  });

  function toggle(id: string) { setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id])); }
  function selectAll() { setSelected(filtered.map((u: any) => u.id)); }
  function clearAll() { setSelected([]); }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (body.trim().length < 1) { toast.error("Message body is required"); return; }
    if (target === "specific" && selected.length === 0) { toast.error("Pick at least one user"); return; }
    setBusy(true);
    try {
      const res = await send({ data: {
        target, user_ids: target === "specific" ? selected : undefined,
        subject: subject || undefined, body,
        category: category || undefined, color: color || undefined,
        cta_label: ctaLabel || undefined, cta_href: userUrl.trim() || ctaHref || undefined,
        files: files.length > 0 ? files : undefined,
      } });
      toast.success(`Sent to ${res.sent} user${res.sent === 1 ? "" : "s"}`);
      setSubject(""); setBody(""); setCtaLabel(""); setCtaHref(""); setUserUrl(""); setCategory(""); setSelected([]); setFiles([]);
    } catch (err: any) { toast.error(err?.message ?? "Could not send"); }
    finally { setBusy(false); }
  }

  return (
    <Card className="p-6">
      <h2 className="font-display text-2xl">Send a message</h2>
      <p className="mt-1 text-sm text-muted-foreground">Message one, several, or every user. Delivered to their Messages inbox.</p>
      <form className="mt-6 grid gap-5" onSubmit={submit}>
        <div className="flex gap-2">
          <Button type="button" variant={target === "all" ? "default" : "outline"} onClick={() => setTarget("all")}>All users</Button>
          <Button type="button" variant={target === "specific" ? "default" : "outline"} onClick={() => setTarget("specific")}>Specific users</Button>
        </div>
        {target === "specific" && (
          <div className="rounded-lg border border-border p-3">
            <div className="flex flex-wrap gap-2 items-center">
              <Input placeholder="Search by name, email, user code" value={search} onChange={(e) => setSearch(e.target.value)} className="flex-1 min-w-[200px]" />
              <Button type="button" variant="outline" size="sm" onClick={selectAll}>Select all</Button>
              <Button type="button" variant="ghost" size="sm" onClick={clearAll}>Clear</Button>
            </div>
            <div className="mt-3 max-h-64 space-y-1 overflow-auto">
              {filtered.map((u: any) => (
                <label key={u.id} className="flex cursor-pointer items-center gap-3 rounded p-2 hover:bg-secondary/50">
                  <Checkbox checked={selected.includes(u.id)} onCheckedChange={() => toggle(u.id)} />
                  <div className="text-sm">
                    <div className="font-medium">{u.first_name} {u.last_name}</div>
                    <div className="text-xs text-muted-foreground">{u.email} · <span className="font-mono">{u.user_code}</span></div>
                  </div>
                </label>
              ))}
              {filtered.length === 0 && <p className="p-3 text-sm text-muted-foreground">No users match.</p>}
            </div>
            <p className="mt-2 text-xs text-muted-foreground">{selected.length} selected</p>
          </div>
        )}
        <div className="grid gap-4 md:grid-cols-[1fr_180px]">
          <div>
            <Label>Category label (optional)</Label>
            <Input value={category} onChange={(e) => setCategory(e.target.value)} placeholder="e.g. Promo · Update · News" />
          </div>
          <div>
            <Label>Category color</Label>
            <div className="flex items-center gap-2">
              <input type="color" value={color} onChange={(e) => setColor(e.target.value)} className="h-9 w-14 rounded border border-border bg-transparent" />
              <Input value={color} onChange={(e) => setColor(e.target.value)} />
            </div>
          </div>
        </div>
        <div><Label>Title</Label><Input value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="Announcement" /></div>
        <div><Label>Message body</Label><Textarea rows={5} value={body} onChange={(e) => setBody(e.target.value)} placeholder="Write your message here" /></div>
        <div className="grid min-w-0 gap-4 md:grid-cols-2 [&>*]:min-w-0">
          <div><Label>Button label (optional)</Label><Input value={ctaLabel} onChange={(e) => setCtaLabel(e.target.value)} placeholder="e.g. Make your first order" /></div>
          <div><Label>Button link (optional)</Label>
            <SearchableSelect
              value={ctaHref}
              onChange={setCtaHref}
              placeholder="Choose destination"
              options={[
                { value: "", label: "None" },
                { value: "/services", label: "Order now" },
                { value: "/orders", label: "My orders" },
                { value: "/wallet", label: "Wallet" },
                { value: "/support", label: "Support" },
                { value: "/profile", label: "Profile" },
              ]}
            />
          </div>
        </div>
        <div>
          <Label htmlFor="message-user-url">User URL (optional)</Label>
          <Input
            id="message-user-url"
            type="url"
            value={userUrl}
            onChange={(event) => setUserUrl(event.target.value)}
            placeholder="https://example.com/page"
          />
          <p className="mt-1 text-xs text-muted-foreground">When entered, this replaces the selected button destination.</p>
        </div>
        <div>
          <Label>Attachments (optional)</Label>
          <p className="text-xs text-muted-foreground">Any file added here is delivered with the message and downloadable by the recipient.</p>
          <div className="mt-2">
            <AttachmentPicker value={files} onChange={setFiles} folder="broadcast" label="Attachments (optional)" allowMultiple />
          </div>
        </div>
        <div className="flex justify-end"><Button type="submit" disabled={busy}>{busy ? "Sending…" : "Send message"}</Button></div>
      </form>
    </Card>
  );
}

function PopupAdsCard() {
  const qc = useQueryClient();
  const listAds = useServerFn(adminListAds);
  const createAd = useServerFn(adminCreateAd);
  const toggle = useServerFn(adminToggleAd);
  const del = useServerFn(adminDeleteAd);
  const listSvc = useServerFn(listServicesForAd);

  const { data: ads } = useQuery({ queryKey: ["popup-ads-admin"], queryFn: () => listAds() });
  const { data: services } = useQuery({ queryKey: ["ad-services"], queryFn: () => listSvc() });

  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [cta_label, setCtaLabel] = useState("");
  const [cta_href, setCtaHref] = useState("");
  const [category, setCategory] = useState<"promo" | "external" | "review">("promo");
  const [position, setPosition] = useState<"center" | "top" | "bottom">("center");
  const [trigger_when, setTrigger] = useState<"immediate" | "after_10s" | "after_5min" | "after_5s" | "on_order_page">("immediate");
  const [audience, setAudience] = useState<"all" | "ordered" | "non_ordered">("all");
  const [linkServiceId, setLinkServiceId] = useState<string>("");
  const [customUrl, setCustomUrl] = useState("");
  const [recommendQ, setRecommendQ] = useState("How likely are you to recommend Submit Tasks to others?");
  const [satisfactionQ, setSatisfactionQ] = useState("How satisfied are you with your overall experience?");
  const [recommendOpts, setRecommendOpts] = useState<string[]>(["Very Unlikely", "Unlikely", "Neutral", "Likely", "Very Likely"]);
  const [satisfactionOpts, setSatisfactionOpts] = useState<string[]>(["Very Dissatisfied", "Dissatisfied", "Neutral", "Satisfied", "Very Satisfied"]);
  const [mediaPath, setMediaPath] = useState<string>("");
  const [mediaType, setMediaType] = useState<"image" | "video" | "">("");
  const [uploading, setUploading] = useState(false);
  const [busy, setBusy] = useState(false);

  async function onMediaChange(file: File | null) {
    if (!file) { setMediaPath(""); setMediaType(""); return; }
    const kind = file.type.startsWith("video") ? "video" : "image";
    setUploading(true);
    try {
      const path = `${Date.now()}-${file.name.replace(/[^a-zA-Z0-9._-]/g, "_")}`;
      const { error } = await supabase.storage.from("popup-ads").upload(path, file, { upsert: true });
      if (error) throw error;
      setMediaPath(path);
      setMediaType(kind);
      toast.success("Media uploaded");
    } catch (e: any) {
      toast.error(e?.message ?? "Upload failed");
    } finally { setUploading(false); }
  }

  const serviceOptions = ((services ?? []) as any[]).map((s) => ({
    value: s.id, label: s.name, keywords: `${s.slug} ${s.name}`,
  }));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!body.trim()) { toast.error("Message body is required"); return; }
    let href: string | null = cta_href || null;
    let svc: string | null = null;
    if (category === "promo") {
      if (customUrl) href = customUrl;
      else if (linkServiceId) {
        const svcRow = (services ?? []).find((x: any) => x.id === linkServiceId) as any;
        if (svcRow) { href = `/order/${svcRow.slug}`; svc = linkServiceId; }
      }
    }
    setBusy(true);
    try {
      await createAd({ data: {
        title: title || null, body,
        cta_label: category === "review" ? null : (cta_label || null),
        cta_href: category === "review" ? null : href,
        category, position, trigger_when,
        rating_prompt: category === "review",
        active: true,
        audience,
        link_service_id: svc,
        media_path: mediaPath || null,
        media_type: (mediaType || null) as any,
        survey_config: category === "review"
          ? {
              recommend_question: recommendQ,
              satisfaction_question: satisfactionQ,
              recommend_options: recommendOpts.map((o) => o.trim()).filter(Boolean),
              satisfaction_options: satisfactionOpts.map((o) => o.trim()).filter(Boolean),
            }
          : null,
      } });
      toast.success("Pop-up advert created");
      setTitle(""); setBody(""); setCtaLabel(""); setCtaHref(""); setCustomUrl(""); setLinkServiceId("");
      setCategory("promo"); setPosition("center"); setTrigger("immediate"); setAudience("all");
      setMediaPath(""); setMediaType("");
      qc.invalidateQueries({ queryKey: ["popup-ads-admin"] });
    } catch (e: any) { toast.error(e?.message ?? "Failed"); }
    finally { setBusy(false); }
  }

  return (
    <Card className="p-6">
      <h2 className="font-display text-2xl">Pop-up advert</h2>
      <p className="mt-1 text-sm text-muted-foreground">Show a modal to users. Each user can dismiss with X and won't see it again.</p>
      <form className="mt-6 grid min-w-0 gap-4" onSubmit={submit}>
        <div>
          <Label>{category === "review" ? "Prompt for star rating" : "Message body *"}</Label>
          <Textarea rows={category === "review" ? 2 : 4} value={body} onChange={(e) => setBody(e.target.value)}
            placeholder={category === "review" ? "e.g. Rate your experience" : "Message shown to users"} required />
        </div>
        <div><Label>Title (optional)</Label><Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Optional title" /></div>

        <div className="grid min-w-0 gap-4 md:grid-cols-2 [&>*]:min-w-0">
          <div>
            <Label>Category</Label>
            <select className="w-full min-w-0 max-w-full h-9 rounded-md border border-input bg-background px-3 text-sm" value={category} onChange={(e) => setCategory(e.target.value as any)}>
              <option value="promo">Promote a task</option>
              <option value="external">Buy / purchase (external)</option>
              <option value="review">Review / feedback</option>
            </select>
          </div>
          <div>
            <Label>Audience</Label>
            <select className="w-full min-w-0 max-w-full h-9 rounded-md border border-input bg-background px-3 text-sm" value={audience} onChange={(e) => setAudience(e.target.value as any)}>
              <option value="all">All users</option>
              <option value="ordered">Users who have ordered</option>
              <option value="non_ordered">Users who haven't ordered</option>
            </select>
          </div>
        </div>

        <div className="grid min-w-0 gap-4 md:grid-cols-2 [&>*]:min-w-0">
          <div>
            <Label>Position</Label>
            <select className="w-full min-w-0 max-w-full h-9 rounded-md border border-input bg-background px-3 text-sm" value={position} onChange={(e) => setPosition(e.target.value as any)}>
              <option value="center">Center</option><option value="top">Top</option><option value="bottom">Bottom</option>
            </select>
          </div>
          <div>
            <Label>When to show</Label>
            <select className="w-full min-w-0 max-w-full h-9 rounded-md border border-input bg-background px-3 text-sm" value={trigger_when} onChange={(e) => setTrigger(e.target.value as any)}>
              <option value="immediate">Immediately</option>
              <option value="after_10s">10 seconds after entering Submit Tasks</option>
              <option value="after_5min">5 minutes after entering Submit Tasks</option>
              <option value="on_order_page">On order page</option>
            </select>
          </div>
        </div>

        {category === "promo" && (
          <div className="grid gap-3 rounded-lg border border-border p-3">
            <div>
              <Label>Link to a task (searchable)</Label>
              <SearchableSelect
                options={serviceOptions}
                value={linkServiceId}
                onChange={setLinkServiceId}
                placeholder="Pick any task from Order Now…"
              />
            </div>
            <div>
              <Label>Or custom URL (overrides task)</Label>
              <Input value={customUrl} onChange={(e) => setCustomUrl(e.target.value)} placeholder="https://…" />
            </div>
            <div>
              <Label>Button label</Label>
              <Input value={cta_label} onChange={(e) => setCtaLabel(e.target.value)} placeholder="e.g. Order now" />
            </div>
          </div>
        )}

        {category === "external" && (
          <div className="grid min-w-0 gap-4 md:grid-cols-2 [&>*]:min-w-0">
            <div><Label>CTA label</Label><Input value={cta_label} onChange={(e) => setCtaLabel(e.target.value)} placeholder="Buy now" /></div>
            <div><Label>CTA link (external URL)</Label><Input value={cta_href} onChange={(e) => setCtaHref(e.target.value)} placeholder="https://…" /></div>
          </div>
        )}

        {category === "review" && (
          <div className="grid gap-3 rounded-lg border border-border p-3">
            <p className="text-sm font-medium">Survey questions</p>
            <div className="min-w-0">
              <Label>Recommend question</Label>
              <Input value={recommendQ} onChange={(e) => setRecommendQ(e.target.value)} />
              <OptionsEditor label="Answer options" options={recommendOpts} onChange={setRecommendOpts} />
            </div>
            <div className="min-w-0">
              <Label>Satisfaction question</Label>
              <Input value={satisfactionQ} onChange={(e) => setSatisfactionQ(e.target.value)} />
              <OptionsEditor label="Answer options" options={satisfactionOpts} onChange={setSatisfactionOpts} />
            </div>
            <p className="text-xs text-muted-foreground">Feedback is delivered as a support ticket in the Support tab.</p>
          </div>
        )}

        <div className="grid gap-2 rounded-lg border border-border p-3">
          <Label>Image or video (optional)</Label>
          <p className="text-xs text-muted-foreground">
            Recommended <strong>1080×1080 px</strong> (1:1 square) so it looks sharp on both phone and desktop.
            Max ~10&nbsp;MB.
          </p>
          <div className="flex items-center gap-2">
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-md border border-input bg-background px-3 py-1.5 text-sm hover:bg-secondary">
              <Upload className="h-4 w-4" /> {uploading ? "Uploading…" : mediaPath ? "Replace file" : "Choose file"}
              <input type="file" accept="image/*,video/*" className="hidden"
                onChange={(e) => onMediaChange(e.target.files?.[0] ?? null)} />
            </label>
            {mediaPath && (
              <>
                <span className="text-xs text-muted-foreground truncate max-w-[240px]">{mediaType}: {mediaPath}</span>
                <Button type="button" size="sm" variant="ghost" onClick={() => onMediaChange(null)}>Remove</Button>
              </>
            )}
          </div>
        </div>

        <div className="flex justify-end"><Button type="submit" disabled={busy || uploading}>{busy ? "Publishing…" : "Publish pop-up"}</Button></div>
      </form>

      <div className="mt-8">
        <h3 className="font-display text-lg">Active & past pop-ups</h3>
        <div className="mt-3 space-y-2">
          {(ads ?? []).length === 0 && <p className="text-sm text-muted-foreground">No pop-ups yet.</p>}
          {(ads ?? []).map((a: any) => (
            <div key={a.id} className="flex items-start justify-between gap-3 rounded-md border border-border p-3">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-full bg-secondary px-2 py-0.5 text-xs">{a.category}</span>
                  <span className="rounded-full bg-secondary px-2 py-0.5 text-xs">{a.position}</span>
                  <span className="rounded-full bg-secondary px-2 py-0.5 text-xs">{a.audience ?? "all"}</span>
                  <span className={`rounded-full px-2 py-0.5 text-xs ${a.active ? "bg-green-500/10 text-green-700 dark:text-green-400" : "bg-secondary text-muted-foreground"}`}>
                    {a.active ? "Active" : "Off"}
                  </span>
                </div>
                {a.title && <p className="mt-1 font-medium truncate">{a.title}</p>}
                <p className="mt-1 text-sm text-muted-foreground line-clamp-2">{a.body}</p>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <Button size="sm" variant="ghost" onClick={async () => { await toggle({ data: { id: a.id, active: !a.active } }); qc.invalidateQueries({ queryKey: ["popup-ads-admin"] }); }} aria-label="Toggle">
                  <Power className="h-4 w-4" />
                </Button>
                <Button size="sm" variant="ghost" onClick={async () => { if (!confirm("Delete this pop-up?")) return; await del({ data: { id: a.id } }); qc.invalidateQueries({ queryKey: ["popup-ads-admin"] }); }} aria-label="Delete">
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </Card>
  );
}

// eslint-disable-next-line @typescript-eslint/no-unused-vars
const _keepLinkImportForTypecheck = Link;

function OptionsEditor({
  label,
  options,
  onChange,
}: {
  label: string;
  options: string[];
  onChange: (next: string[]) => void;
}) {
  return (
    <div className="mt-2 min-w-0 space-y-2">
      <Label className="text-xs text-muted-foreground">{label}</Label>
      {options.map((opt, i) => (
        <div key={i} className="flex min-w-0 items-center gap-2">
          <Input
            className="min-w-0 flex-1"
            value={opt}
            onChange={(e) => onChange(options.map((o, j) => (j === i ? e.target.value : o)))}
            placeholder={`Option ${i + 1}`}
          />
          <Button
            type="button"
            size="icon"
            variant="ghost"
            aria-label="Remove option"
            onClick={() => onChange(options.filter((_, j) => j !== i))}
          >
            <X className="h-4 w-4" />
          </Button>
        </div>
      ))}
      <Button type="button" size="sm" variant="outline" onClick={() => onChange([...options, ""])}>
        Add option
      </Button>
    </div>
  );
}
