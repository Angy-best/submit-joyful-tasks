import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { adminUpsertService, adminDeleteService, adminDeleteCategory } from "@/lib/admin.functions";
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
import { Plus, Trash2 } from "lucide-react";

export const Route = createFileRoute("/_authenticated/admin/services")({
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
    return seen;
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
            <div className="flex gap-2">
              <Button size="sm" variant="ghost" onClick={() => startNew(cat)}><Plus className="h-4 w-4 mr-1" />Add to {cat.split(".")[0] || cat}</Button>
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
    <div className="grid gap-2 md:grid-cols-6">
      <div className="md:col-span-2"><Label>Name</Label><Input value={form.name ?? ""} onChange={(e) => setForm({...form, name: e.target.value})} /></div>
      <div className="md:col-span-2">
        <Label>Category</Label>
        <select value={form.category ?? ""} onChange={(e) => setForm({...form, category: e.target.value})}
          className="w-full rounded-md border border-border bg-background px-2 py-2 text-sm h-9">
          <option value="" disabled>Select category…</option>
          {categories.map((c: string) => <option key={c} value={c}>{c}</option>)}
        </select>
      </div>
      <div><Label>Model</Label>
        <select value={form.pricing_model ?? "per_project"} onChange={(e) => setForm({...form, pricing_model: e.target.value})}
          className="w-full rounded-md border border-border bg-background px-2 py-2 text-sm h-9">
          {MODELS.map(m => <option key={m} value={m}>{m}</option>)}
        </select>
      </div>
      <div><Label>Price</Label><Input type="number" step="0.01" value={form.unit_price ?? 0} onChange={(e) => setForm({...form, unit_price: e.target.value})} /></div>
      <div><Label>Days</Label><Input type="number" value={form.delivery_days ?? 1} onChange={(e) => setForm({...form, delivery_days: e.target.value})} /></div>
      <div><Label>Slug</Label><Input value={form.slug ?? ""} onChange={(e) => setForm({...form, slug: e.target.value})} placeholder="auto from name" /></div>
      <div className="md:col-span-4"><Label>Description</Label><Input value={form.description ?? ""} onChange={(e) => setForm({...form, description: e.target.value})} /></div>
      <label className="flex items-end gap-2 text-sm"><input type="checkbox" checked={!!form.active} onChange={(e) => setForm({...form, active: e.target.checked})} /> Active</label>
      <div className="flex items-end gap-2 flex-wrap md:col-span-2">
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
