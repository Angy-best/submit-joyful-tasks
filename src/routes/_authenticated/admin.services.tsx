import { ServiceDeliveryEditor } from "@/components/ServiceDeliveryEditor";
import { sourceFor, configFor } from "@/lib/service-rules";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { adminUpsertService, adminDeleteService, adminDeleteCategory, adminRenameCategory } from "@/lib/admin.functions";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { formatUsd, PRICING_LABEL, type PricingModel } from "@/lib/pricing";
import { toast } from "sonner";
import { useMemo, useState } from "react";
import { Plus, Trash2, Pencil } from "lucide-react";

export const Route = createFileRoute("/_authenticated/admin/services")({
  head: () => ({meta: [{title:"Services and Pricing | Submit Tasks"},{name:"description",content:"Manage Submit Tasks pricing and delivery schedules."},{property:"og:title",content:"Services and Pricing | Submit Tasks"},{property:"og:description",content:"Manage service pricing and delivery schedules."},{property:"og:type",content:"website"},{name:"twitter:card",content:"summary"}]}),
  component: AdminServices,
});

const MODELS: PricingModel[] = ["per_word","per_minute","per_slide","per_page","per_email","per_design","per_project"];

function categoryLetter(c: string): string {
  const m = c.match(/^([A-Z])\./);
  return m ? m[1] : "Z";
}

function slugify(s: string) {
  return s.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

function AdminServices() {
  const upsert = useServerFn(adminUpsertService);
  const delService = useServerFn(adminDeleteService);
  const delCategory = useServerFn(adminDeleteCategory);
  const renameCategory = useServerFn(adminRenameCategory);
  const qc = useQueryClient();
  const { data } = useQuery({
    queryKey: ["admin-services"],
    queryFn: async () => {
      const { data } = await supabase.from("services").select("*").eq("active", true).order("sort_order");
      return data ?? [];
    },
  });
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<any>({});
  const [extraCategories, setExtraCategories] = useState<string[]>([]);
  const [confirmDelTask, setConfirmDelTask] = useState<{ id: string; name: string } | null>(null);
  const [confirmDelCat, setConfirmDelCat] = useState<string | null>(null);

  const categories = useMemo(() => {
    // Preserve first-seen order from DB (already ordered by sort_order),
    // then append newly-created extra categories at the bottom.
    const seen: string[] = [];
    (data ?? []).forEach((s: any) => { if (s.category && !seen.includes(s.category)) seen.push(s.category); });
    extraCategories.forEach(c => { if (!seen.includes(c)) seen.push(c); });
    // Categories always render alphabetically, regardless of when they were added.
    return seen.sort((a, b) => a.localeCompare(b, undefined, { sensitivity: "base" }));
  }, [data, extraCategories]);

  const grouped = useMemo(() => {
    const list = data ?? [];
    const seenNames = new Set<string>();
    const deduped = list.filter((s: any) => {
      const k = (s.name ?? "").trim().toLowerCase();
      if (seenNames.has(k)) return false;
      seenNames.add(k);
      return true;
    });
    const map = new Map<string, any[]>();
    deduped.forEach((s: any) => {
      const arr = map.get(s.category) ?? [];
      arr.push(s);
      map.set(s.category, arr);
    });
    return categories
      .map((c) => [c, map.get(c) ?? []] as [string, any[]])
      .filter(([, items]) => items.length > 0);
  }, [data, categories]);

  function startEdit(s: any) {
    setEditingId(s.id);
    setForm({
      ...s,
      required_fields: Array.isArray(s.required_fields) ? [...s.required_fields] : [],
      optional_fields: Array.isArray(s.optional_fields) ? [...s.optional_fields] : [],
    });
  }

  function startNew(cat?: string) {
    setEditingId("__new__");
    setForm({
      id: undefined,
      name: "",
      slug: "",
      category: cat ?? categories[0] ?? "",
      pricing_model: "per_project",
      unit_price: 0,
      delivery_days: 3,
      active: true,
      description: "",
      required_fields: ["task_title", "brief_instructions"],
      optional_fields: [],
    });
  }

  function addCategory() {
    const name = window.prompt("New category name (e.g. 'L. Marketing')");
    if (!name || !name.trim()) return;
    const trimmed = name.trim();
    if (categories.includes(trimmed)) { toast.info("Category already exists"); return; }
    setExtraCategories(prev => [...prev, trimmed]);
    toast.success(`Added category "${trimmed}". Create a task under it.`);
  }

  async function save() {
    try {
      const slug = form.slug?.trim() || slugify(form.name || "");
      if (!form.name || !form.category || !slug) { toast.error("Name, category, and slug required"); return; }
      await upsert({ data: {
        id: form.id, category: form.category, name: form.name, slug,
        pricing_model: form.pricing_model, unit_price: Number(form.unit_price),
        calculation_field: sourceFor(form) as any, delivery_config: configFor(form),
        delivery_days: Number(form.delivery_days), active: !!form.active, description: form.description ?? "",
        required_fields: Array.isArray(form.required_fields) ? form.required_fields : [],
        optional_fields: Array.isArray(form.optional_fields) ? form.optional_fields : [],
      }});
      toast.success("Saved");
      setEditingId(null);
      qc.invalidateQueries({ queryKey: ["admin-services"] });
    } catch (e: any) { toast.error(e?.message ?? "Failed"); }
  }

  async function doDeleteTask() {
    if (!confirmDelTask) return;
    try {
      await delService({ data: { id: confirmDelTask.id } });
      toast.success("Task deleted");
      setConfirmDelTask(null);
      setEditingId(null);
      qc.invalidateQueries({ queryKey: ["admin-services"] });
    } catch (e: any) { toast.error(e?.message ?? "Failed"); }
  }

  async function doDeleteCategory() {
    if (!confirmDelCat) return;
    try {
      await delCategory({ data: { category: confirmDelCat } });
      toast.success(`Deleted category "${confirmDelCat}"`);
      setExtraCategories(prev => prev.filter(c => c !== confirmDelCat));
      setConfirmDelCat(null);
      qc.invalidateQueries({ queryKey: ["admin-services"] });
    } catch (e: any) { toast.error(e?.message ?? "Failed"); }
  }

  async function doRenameCategory(from: string) {
    const to = window.prompt(`Rename category "${from}" to:`, from);
    if (!to) return;
    const trimmed = to.trim();
    if (!trimmed || trimmed === from) return;
    try {
      await renameCategory({ data: { from, to: trimmed } });
      toast.success(`Renamed to "${trimmed}"`);
      setExtraCategories(prev => prev.map(c => c === from ? trimmed : c));
      qc.invalidateQueries({ queryKey: ["admin-services"] });
    } catch (e: any) { toast.error(e?.message ?? "Failed"); }
  }

  const editingNew = editingId === "__new__";

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground">Tasks grouped by category. New categories and tasks are added to the bottom.</p>
        <div className="flex gap-2">
          <Button size="sm" variant="outline" onClick={addCategory}><Plus className="h-4 w-4 mr-1" />Add category</Button>
          <Button size="sm" onClick={() => startNew()}><Plus className="h-4 w-4 mr-1" />Add task</Button>
        </div>
      </div>

      {editingNew && (
        <Card className="p-4">
          <h3 className="font-medium mb-2">New task</h3>
          <EditForm form={form} setForm={setForm} categories={categories} onSave={save} onCancel={() => setEditingId(null)} onDelete={null} />
        </Card>
      )}

      {grouped.map(([cat, items]) => (
        <section key={cat}>
          <div className="flex items-center justify-between mb-2">
            <h2 className="font-display text-lg">{cat}</h2>
            <div className="flex flex-wrap items-center gap-2">
              <Button size="sm" variant="ghost" onClick={() => startNew(cat)}><Plus className="h-4 w-4 mr-1" />Add to {cat.split(".")[0] || cat}</Button>
              <Button size="sm" variant="ghost" onClick={() => doRenameCategory(cat)}><Pencil className="h-4 w-4 mr-1" />Rename</Button>
              <Button size="sm" variant="ghost" className="text-destructive hover:text-destructive" onClick={() => setConfirmDelCat(cat)}>
                <Trash2 className="h-4 w-4 mr-1" />Delete category
              </Button>
            </div>
          </div>
          <Card className="divide-y divide-border">
            {items.map((s: any) => (
              <div key={s.id} className="p-4 space-y-2">
                {editingId === s.id ? (
                  <EditForm form={form} setForm={setForm} categories={categories} onSave={save} onCancel={() => setEditingId(null)} onDelete={() => setConfirmDelTask({ id: s.id, name: s.name })} />
                ) : (
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="font-medium">{s.name}</p>
                      <p className="text-xs text-muted-foreground">{formatUsd(Number(s.unit_price))} {PRICING_LABEL[s.pricing_model as PricingModel]} · {s.delivery_days}d · {s.active ? "Active" : "Disabled"}</p>
                    </div>
                    <Button size="sm" variant="outline" onClick={() => startEdit(s)}>Edit</Button>
                  </div>
                )}
              </div>
            ))}
          </Card>
        </section>
      ))}

      <AlertDialog open={!!confirmDelTask} onOpenChange={(o) => !o && setConfirmDelTask(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this task?</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete "{confirmDelTask?.name}"? This cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>No</AlertDialogCancel>
            <AlertDialogAction onClick={(e) => { e.preventDefault(); doDeleteTask(); }}>Yes, delete</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={!!confirmDelCat} onOpenChange={(o) => !o && setConfirmDelCat(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this category?</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete "{confirmDelCat}"? All tasks in this category will be deleted too. This cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>No</AlertDialogCancel>
            <AlertDialogAction onClick={(e) => { e.preventDefault(); doDeleteCategory(); }}>Yes, delete</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}


function EditForm({ form, setForm, categories, onSave, onCancel, onDelete }: any) {
  return (
    <div className="grid min-w-0 gap-2 md:grid-cols-6">
      <div className="min-w-0 md:col-span-2"><Label>Name</Label><Input value={form.name ?? ""} onChange={(e) => setForm({...form, name: e.target.value})} /></div>
      <div className="min-w-0 md:col-span-2">
        <Label>Category</Label>
        <select value={form.category ?? ""} onChange={(e) => setForm({...form, category: e.target.value})}
          className="w-full min-w-0 max-w-full rounded-md border border-border bg-background px-2 py-2 text-sm h-9">
          <option value="" disabled>Select category…</option>
          {categories.map((c: string) => <option key={c} value={c}>{c}</option>)}
        </select>
      </div>
      <div><Label>Model</Label>
        <select value={form.pricing_model ?? "per_project"} onChange={(e) => setForm({...form, pricing_model: e.target.value})}
          className="w-full min-w-0 max-w-full rounded-md border border-border bg-background px-2 py-2 text-sm h-9">
          {MODELS.map(m => <option key={m} value={m}>{m}</option>)}
        </select>
      </div>
      <div><Label>Price</Label><Input type="number" step="0.01" value={form.unit_price ?? 0} onChange={(e) => setForm({...form, unit_price: e.target.value})} /></div>
      <div><Label>Slug</Label><Input value={form.slug ?? ""} onChange={(e) => setForm({...form, slug: e.target.value})} placeholder="auto from name" /></div>
      <div className="md:col-span-4"><Label>Description</Label><Input value={form.description ?? ""} onChange={(e) => setForm({...form, description: e.target.value})} /></div>
      <label className="flex items-end gap-2 text-sm"><input type="checkbox" checked={!!form.active} onChange={(e) => setForm({...form, active: e.target.checked})} /> Active</label>
      <div className="md:col-span-6">
        <FieldsManager form={form} setForm={setForm} />
      </div>
      <div className="md:col-span-6 rounded-md border border-border p-3">
        <Label className="text-sm">Delivery settings</Label>
        <div className="mt-2 grid gap-2 md:grid-cols-6">
          <ServiceDeliveryEditor form={form} setForm={setForm} />
        </div>
      </div>
      <div className="flex items-end gap-2 flex-wrap md:col-span-6">
        <Button size="sm" onClick={onSave}>Save</Button>
        <Button size="sm" variant="outline" onClick={onCancel}>Cancel</Button>
        {onDelete && (
          <Button size="sm" variant="destructive" onClick={onDelete}>
            <Trash2 className="h-4 w-4 mr-1" />Delete task
          </Button>
        )}
      </div>
    </div>
  );
}

const ALL_FIELDS: { key: string; label: string }[] = [
  { key: "task_title", label: "Task title" },
  { key: "brief_instructions", label: "Brief description" },
  { key: "input_text", label: "Input text" },
  { key: "length", label: "Length" },
  { key: "dimensions_px", label: "Dimensions (Height/Width px)" },

  { key: "image_upload", label: "Image upload" },
  { key: "file_upload", label: "File upload" },
  { key: "document_upload", label: "Document upload" },
  { key: "video_upload", label: "Video upload" },
  { key: "audio_upload", label: "Audio upload" },
];

function FieldsManager({ form, setForm }: any) {
  const required: string[] = Array.isArray(form.required_fields) ? form.required_fields : [];
  const optional: string[] = Array.isArray(form.optional_fields) ? form.optional_fields : [];
  const used = new Set([...required, ...optional]);
  const available = ALL_FIELDS.filter(f => !used.has(f.key));

  function addField(key: string, kind: "required" | "optional") {
    if (!key) return;
    setForm({
      ...form,
      required_fields: kind === "required" ? [...required, key] : required,
      optional_fields: kind === "optional" ? [...optional, key] : optional,
    });
  }
  function removeField(key: string) {
    setForm({
      ...form,
      required_fields: required.filter(k => k !== key),
      optional_fields: optional.filter(k => k !== key),
    });
  }
  function toggleKind(key: string) {
    if (required.includes(key)) {
      setForm({ ...form, required_fields: required.filter(k => k !== key), optional_fields: [...optional, key] });
    } else if (optional.includes(key)) {
      setForm({ ...form, optional_fields: optional.filter(k => k !== key), required_fields: [...required, key] });
    }
  }

  const labelFor = (k: string) => ALL_FIELDS.find(f => f.key === k)?.label ?? k;

  return (
    <div className="rounded-md border border-border p-3 space-y-3">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <Label className="text-sm">Order form fields</Label>
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <select
            className="min-w-0 max-w-full rounded-md border border-border bg-background px-2 py-1 text-sm h-8"
            defaultValue=""
            onChange={(e) => { addField(e.target.value, "required"); e.target.value = ""; }}
          >
            <option value="" disabled>+ Add required field…</option>
            {available.map(f => <option key={f.key} value={f.key}>{f.label}</option>)}
          </select>
          <select
            className="min-w-0 max-w-full rounded-md border border-border bg-background px-2 py-1 text-sm h-8"
            defaultValue=""
            onChange={(e) => { addField(e.target.value, "optional"); e.target.value = ""; }}
          >
            <option value="" disabled>+ Add optional field…</option>
            {available.map(f => <option key={f.key} value={f.key}>{f.label}</option>)}
          </select>
        </div>
      </div>
      {used.size === 0 && <p className="text-xs text-muted-foreground">No fields yet. Add fields to appear on the order page.</p>}
      <div className="flex flex-wrap gap-2">
        {[...required.map(k => ({ k, kind: "required" as const })), ...optional.map(k => ({ k, kind: "optional" as const }))].map(({ k, kind }) => (
          <div key={k} className={`flex items-center gap-1 max-w-full flex-wrap break-words rounded-full border px-2 py-1 text-xs ${kind === "required" ? "border-primary/40 bg-primary/5" : "border-border bg-secondary/40"}`}>
            <span className="font-medium">{labelFor(k)}</span>
            <button type="button" onClick={() => toggleKind(k)} className="ml-1 rounded px-1 hover:bg-background" title="Toggle required/optional">
              {kind === "required" ? "Required" : "Optional"}
            </button>
            <button type="button" onClick={() => removeField(k)} className="ml-1 text-destructive hover:opacity-80" title="Remove field">
              <Trash2 className="h-3 w-3" />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
