import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { toast } from "sonner";
import { broadcastMessage, listUsersForBroadcast } from "@/lib/messages.functions";

export const Route = createFileRoute("/_authenticated/admin/broadcast")({
  head: () => ({ meta: [{ title: "Messages · Admin" }, { name: "robots", content: "noindex" }] }),
  component: BroadcastPage,
});

function BroadcastPage() {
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

  function toggle(id: string) {
    setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));
  }
  function selectAll() { setSelected(filtered.map((u: any) => u.id)); }
  function clearAll() { setSelected([]); }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (body.trim().length < 1) { toast.error("Message body is required"); return; }
    if (target === "specific" && selected.length === 0) { toast.error("Pick at least one user"); return; }
    setBusy(true);
    try {
      const res = await send({
        data: {
          target,
          user_ids: target === "specific" ? selected : undefined,
          subject: subject || undefined,
          body,
          category: category || undefined,
          color: color || undefined,
          cta_label: ctaLabel || undefined,
          cta_href: ctaHref || undefined,
        },
      });
      toast.success(`Sent to ${res.sent} user${res.sent === 1 ? "" : "s"}`);
      setSubject(""); setBody(""); setCtaLabel(""); setCtaHref(""); setCategory(""); setSelected([]);
    } catch (err: any) {
      toast.error(err?.message ?? "Could not send");
    } finally { setBusy(false); }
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

        <div>
          <Label>Title</Label>
          <Input value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="Announcement" />
        </div>
        <div>
          <Label>Message body</Label>
          <Textarea rows={5} value={body} onChange={(e) => setBody(e.target.value)} placeholder="Write your message here" />
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          <div>
            <Label>Button label (optional)</Label>
            <Input value={ctaLabel} onChange={(e) => setCtaLabel(e.target.value)} placeholder="e.g. Make your first order" />
          </div>
          <div>
            <Label>Button link (optional)</Label>
            <Input value={ctaHref} onChange={(e) => setCtaHref(e.target.value)} placeholder="/services" />
          </div>
        </div>

        <div className="flex justify-end">
          <Button type="submit" disabled={busy}>{busy ? "Sending…" : "Send message"}</Button>
        </div>
      </form>
    </Card>
  );
}
