import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { supabase } from "@/integrations/supabase/client";
import {
  getAppSettings,
  updateAppSetting,
  adminListStorageFiles,
  adminDeleteStorageFiles,
} from "@/lib/settings.functions";
import {
  adminListWalletCreditCodes,
  adminCreateWalletCreditCode,
  adminRevokeWalletCreditCode,
  adminDeleteWalletCreditCode,
} from "@/lib/wallet-credits.functions";
import {
  adminListCoupons,
  adminCreateCoupon,
  adminUpdateCoupon,
  adminDeleteCoupon,
} from "@/lib/coupons.functions";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Trash2, Play, Upload, RefreshCw, Plus, Ban, Check, ChevronDown, MoreVertical } from "lucide-react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { adminListUsers } from "@/lib/admin.functions";
import { COUNTRIES } from "@/lib/countries";
import { cn } from "@/lib/utils";
import { AdminReferralCard } from "@/components/AdminReferralCard";
import { formatUsd } from "@/lib/pricing";


export const Route = createFileRoute("/_authenticated/admin/settings")({
  component: AdminSettings,
});

type Preset = "week" | "month" | "year" | "custom";

function AdminSettings() {
  const qc = useQueryClient();
  const load = useServerFn(getAppSettings);
  const save = useServerFn(updateAppSetting);

  const { data: settings } = useQuery({ queryKey: ["app-settings"], queryFn: () => load() });

  return (
    <div className="space-y-8">
      <PauseCard settings={settings} save={save} qc={qc} />
      <OrderCapsCard settings={settings} save={save} qc={qc} />
      <RevisionSettingsCard settings={settings} save={save} qc={qc} />
      <WalletLimitsCard settings={settings} save={save} qc={qc} />
      <SessionExpiryCard settings={settings} save={save} qc={qc} />
      <EmailConnectCard settings={settings} save={save} qc={qc} />

      <UploadLimitsCard settings={settings} save={save} qc={qc} />
      <NotificationSoundsCard settings={settings} save={save} qc={qc} />
      <FilesCard />
      <WalletCreditCodesCard />
      <CouponsCard />
      <TaxCard settings={settings} save={save} qc={qc} />
      <AdminReferralCard />
      <PaymentsTestModeCard settings={settings} save={save} qc={qc} />


    </div>
  );
}

// Multi-select dropdown with search. Renders "All X" or "N selected".
function MultiSelectDropdown({
  label, options, values, onChange, allLabel = "All",
}: {
  label: string;
  options: { value: string; label: string; keywords?: string }[];
  values: string[];
  onChange: (next: string[]) => void;
  allLabel?: string;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter(o => `${o.label} ${o.keywords ?? ""}`.toLowerCase().includes(q));
  }, [options, query]);
  const allSelected = values.length === 0 || values.length === options.length;
  const summary = allSelected ? allLabel : `${values.length} selected`;
  function toggle(v: string) {
    onChange(values.includes(v) ? values.filter(x => x !== v) : [...values, v]);
  }
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button type="button" variant="outline" className="w-full justify-between font-normal">
          <span className="truncate">{summary}</span>
          <ChevronDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="p-0 w-[--radix-popover-trigger-width] min-w-[280px]" align="start">
        <div className="p-2 border-b border-border">
          <Input placeholder={`Search ${label.toLowerCase()}...`} value={query} onChange={(e) => setQuery(e.target.value)} className="h-8" />
        </div>
        <div className="p-2 border-b border-border flex gap-2">
          <Button size="sm" variant="outline" className="flex-1 h-7" onClick={() => onChange(options.map(o => o.value))}>Select all</Button>
          <Button size="sm" variant="ghost" className="flex-1 h-7" onClick={() => onChange([])}>Clear</Button>
        </div>
        <div className="max-h-[300px] overflow-auto p-1">
          {filtered.length === 0 && <p className="p-3 text-center text-xs text-muted-foreground">No matches.</p>}
          {filtered.map(o => {
            const active = values.includes(o.value);
            return (
              <button
                key={o.value}
                type="button"
                onClick={() => toggle(o.value)}
                className={cn(
                  "flex w-full items-center gap-2 rounded-sm px-2 py-1.5 text-sm hover:bg-accent",
                  active && "bg-accent/50",
                )}
              >
                <span className={cn("grid h-4 w-4 place-items-center rounded border", active ? "bg-primary border-primary text-primary-foreground" : "border-input")}>
                  {active && <Check className="h-3 w-3" />}
                </span>
                <span className="truncate flex-1 text-left">{o.label}</span>
              </button>
            );
          })}
        </div>
      </PopoverContent>
    </Popover>
  );
}

function CouponDetail({ k, v }: { k: string; v: string }) {
  return (
    <div className="min-w-0 rounded-md bg-secondary/40 px-3 py-2">
      <dt className="text-[11px] uppercase tracking-wide text-muted-foreground">{k}</dt>
      <dd className="mt-0.5 break-words text-sm font-medium text-foreground">{v}</dd>
    </div>
  );
}

function CouponsCard() {

  const qc = useQueryClient();
  const list = useServerFn(adminListCoupons);
  const create = useServerFn(adminCreateCoupon);
  const update = useServerFn(adminUpdateCoupon);
  const del = useServerFn(adminDeleteCoupon);
  const listUsersFn = useServerFn(adminListUsers);
  const { data } = useQuery({ queryKey: ["admin-coupons"], queryFn: () => list() });
  const { data: services } = useQuery({
    queryKey: ["admin-services-picker"],
    queryFn: async () => {
      const { data } = await supabase.from("services").select("id,name,category").eq("active", true).order("category");
      return data ?? [];
    },
  });
  const { data: users } = useQuery({ queryKey: ["admin-users-picker"], queryFn: () => listUsersFn() });
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<any>(defaultCoupon());
  const [confirmDel, setConfirmDel] = useState<string | null>(null);
  const [confirmStop, setConfirmStop] = useState<any | null>(null);
  const [serviceScope, setServiceScope] = useState<"all" | "selected">("all");

  function defaultCoupon() {
    return {
      code: "", discount_type: "percent", discount_value: 10,
      starts_at: "", expires_at: "",
      max_uses_per_user: 1, min_order_amount: 0,
      audience: "all", user_ids: [] as string[],
      applies_to_all_services: true, service_ids: [] as string[],
      active: true,
    };
  }

  async function submit() {
    try {
      if (!form.code.trim()) return toast.error("Code is required");
      await create({ data: {
        code: form.code.trim(),
        discount_type: form.discount_type,
        discount_value: Number(form.discount_value),
        starts_at: form.starts_at ? new Date(form.starts_at).toISOString() : null,
        expires_at: form.expires_at || null,
        max_uses_per_user: Number(form.max_uses_per_user) || 1,
        min_order_amount: Number(form.min_order_amount) || 0,
        audience: form.audience,
        user_ids: form.user_ids,
        applies_to_all_services: serviceScope === "all",
        service_ids: serviceScope === "all" ? [] : form.service_ids,
        active: !!form.active,
      }});
      toast.success("Coupon created");
      setOpen(false); setForm(defaultCoupon());
      qc.invalidateQueries({ queryKey: ["admin-coupons"] });
    } catch (e: any) { toast.error(e?.message ?? "Failed"); }
  }

  const coupons = data?.coupons ?? [];
  const usage = data?.usage ?? {};

  return (
    <Card className="p-5 space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="font-display text-xl">Coupon codes</h2>
          <p className="text-sm text-muted-foreground">Percentage or fixed discounts. Applied at checkout on the order page.</p>
        </div>
        <Button size="sm" onClick={() => setOpen((v) => !v)}><Plus className="h-4 w-4 mr-1" /> {open ? "Close" : "New coupon"}</Button>
      </div>

      {open && (
        <div className="grid gap-3 rounded-lg border border-border p-4 md:grid-cols-2">
          <div><Label>Coupon code</Label><Input value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })} placeholder="WELCOME10" /></div>
          <div>
            <Label>Discount type</Label>
            <select className="mt-1 block w-full rounded-md border border-input bg-background px-3 py-2 text-sm" value={form.discount_type} onChange={(e) => setForm({ ...form, discount_type: e.target.value })}>
              <option value="percent">Percentage (%)</option>
              <option value="fixed">Fixed amount ($)</option>
            </select>
          </div>
          <div><Label>Discount value</Label><Input type="number" value={form.discount_value} onChange={(e) => setForm({ ...form, discount_value: e.target.value })} /></div>
          <div><Label>Minimum order amount ($)</Label><Input type="number" value={form.min_order_amount} onChange={(e) => setForm({ ...form, min_order_amount: e.target.value })} /></div>
          <div><Label>Start date</Label><Input type="datetime-local" value={form.starts_at} onChange={(e) => setForm({ ...form, starts_at: e.target.value })} /></div>
          <div><Label>Expiry date</Label><Input type="datetime-local" value={form.expires_at} onChange={(e) => setForm({ ...form, expires_at: e.target.value })} /></div>
          <div><Label>Uses per customer</Label><Input type="number" value={form.max_uses_per_user} onChange={(e) => setForm({ ...form, max_uses_per_user: e.target.value })} /></div>
          <div>
            <Label>Audience</Label>
            <select className="mt-1 block w-full rounded-md border border-input bg-background px-3 py-2 text-sm" value={form.audience} onChange={(e) => setForm({ ...form, audience: e.target.value })}>
              <option value="all">All users</option>
              <option value="new_users">New users</option>
              <option value="ordered">Ordered users</option>
              <option value="non_ordered">Non ordered users</option>
              <option value="specific_users">Specific users</option>
            </select>
          </div>
          {form.audience === "specific_users" && (
            <div className="md:col-span-2">
              <Label>Specific users</Label>
              <MultiSelectDropdown
                label="users"
                allLabel="Select users"
                options={(users ?? []).map((u: any) => ({
                  value: u.id,
                  label: `${(u.first_name ?? "").trim()} ${(u.last_name ?? "").trim()}`.trim() || u.email || u.user_code || u.id,
                  keywords: `${u.email ?? ""} ${u.user_code ?? ""} ${u.phone ?? ""} ${u.country ?? ""}`,
                }))}
                values={form.user_ids}
                onChange={(v) => setForm({ ...form, user_ids: v })}
              />
            </div>
          )}
          <div className="md:col-span-2 grid gap-2 md:grid-cols-2">
            <div>
              <Label>Applicable services</Label>
              <select
                className="mt-1 block w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                value={serviceScope}
                onChange={(e) => {
                  const v = e.target.value as "all" | "selected";
                  setServiceScope(v);
                  setForm({ ...form, applies_to_all_services: v === "all", service_ids: v === "all" ? [] : form.service_ids });
                }}
              >
                <option value="all">All services</option>
                <option value="selected">Selected services</option>
              </select>
            </div>
            {serviceScope === "selected" && (
              <div>
                <Label>Choose services</Label>
                <MultiSelectDropdown
                  label="services"
                  allLabel="Select services"
                  options={(services ?? []).map((s: any) => ({ value: s.id, label: s.name, keywords: s.category ?? "" }))}
                  values={form.service_ids}
                  onChange={(v) => setForm({ ...form, service_ids: v })}
                />
              </div>
            )}
          </div>
          <div className="flex items-center gap-3 pt-6">
            <Switch checked={form.active} onCheckedChange={(v) => setForm({ ...form, active: !!v })} />
            <Label>Active</Label>
          </div>
          <div className="md:col-span-2 flex justify-end"><Button onClick={submit}>Create coupon</Button></div>
        </div>
      )}

      <div className="divide-y divide-border rounded-lg border border-border">
        {coupons.length === 0 && <p className="p-5 text-center text-sm text-muted-foreground">No coupons yet.</p>}
        {coupons.map((c: any) => {
          const expired = c.expires_at && new Date(c.expires_at).getTime() < Date.now();
          const audienceLabel: Record<string, string> = {
            all: "All users", new_users: "New users", ordered: "Ordered users",
            non_ordered: "Non ordered users", specific_users: "Specific users",
          };
          const serviceNames = c.applies_to_all_services
            ? "All services"
            : ((c.service_ids ?? []) as string[])
                .map((id) => (services ?? []).find((s: any) => s.id === id)?.name)
                .filter(Boolean)
                .join(", ") || "No services selected";
          const fmtDate = (v: string) => new Date(v).toLocaleString(undefined, { year: "numeric", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
          return (
            <div key={c.id} className="p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="font-mono text-base font-semibold">{c.code}</p>
                <div className="flex items-center gap-2">
                  <span className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${
                    !c.active ? "bg-secondary" : expired ? "bg-orange-500/15 text-orange-600" : "bg-green-500/15 text-green-600"
                  }`}>{!c.active ? "Inactive" : expired ? "Expired" : "Active"}</span>
                  {c.active && !expired && (
                    <Button size="sm" variant="outline" onClick={() => setConfirmStop(c)}><Ban className="h-4 w-4 mr-1" /> Stop</Button>
                  )}
                  <Button size="sm" variant="ghost" onClick={() => setConfirmDel(c.id)}><Trash2 className="h-4 w-4" /></Button>
                </div>
              </div>
              <div className="min-w-0">
                <dl className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
                  <CouponDetail k="Discount" v={c.discount_type === "percent" ? `${c.discount_value}% off` : `$${Number(c.discount_value).toFixed(2)} off`} />
                  <CouponDetail k="Audience" v={audienceLabel[c.audience] ?? c.audience.replaceAll("_", " ")} />
                  {c.audience === "specific_users" && (
                    <CouponDetail k="Selected customers" v={`${(c.user_ids ?? []).length}`} />
                  )}
                  <CouponDetail k="Services" v={serviceNames} />
                  <CouponDetail k="Minimum order" v={Number(c.min_order_amount) > 0 ? `$${Number(c.min_order_amount).toFixed(2)}` : "None"} />
                  <CouponDetail k="Uses per customer" v={`${c.max_uses_per_user}`} />
                  <CouponDetail k="Times used" v={`${usage[c.id] ?? 0}`} />
                  <CouponDetail k="Starts" v={c.starts_at ? fmtDate(c.starts_at) : "Immediately"} />
                  <CouponDetail k="Expires" v={c.expires_at ? fmtDate(c.expires_at) : "No expiry"} />
                </dl>
              </div>
            </div>
          );
        })}

      </div>

      <AlertDialog open={!!confirmStop} onOpenChange={(o) => !o && setConfirmStop(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Stop this coupon?</AlertDialogTitle>
            <AlertDialogDescription>It will no longer be accepted at checkout. You can reactivate later.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>No</AlertDialogCancel>
            <AlertDialogAction onClick={async () => {
              try {
                await update({ data: { id: confirmStop.id, patch: { active: false } } });
                toast.success("Coupon stopped");
                qc.invalidateQueries({ queryKey: ["admin-coupons"] });
              } catch (e: any) { toast.error(e?.message ?? "Failed"); }
              finally { setConfirmStop(null); }
            }}>Yes, stop it</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={!!confirmDel} onOpenChange={(o) => !o && setConfirmDel(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this coupon?</AlertDialogTitle>
            <AlertDialogDescription>This cannot be undone.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>No</AlertDialogCancel>
            <AlertDialogAction onClick={async () => {
              try {
                await del({ data: { id: confirmDel! } });
                toast.success("Coupon deleted");
                qc.invalidateQueries({ queryKey: ["admin-coupons"] });
              } catch (e: any) { toast.error(e?.message ?? "Failed"); }
              finally { setConfirmDel(null); }
            }}>Yes, delete</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  );
}

function TaxCard({ settings, save, qc }: any) {
  const cur = settings?.tax_config ?? {};
  const [enabled, setEnabled] = useState(!!cur.enabled);
  const [name, setName] = useState<string>(cur.name ?? "VAT");
  const [rate, setRate] = useState<number>(Number(cur.rate ?? 0));
  const [serviceScope, setServiceScope] = useState<"all" | "selected">(cur.applies_to_all_services === false ? "selected" : "all");
  const [serviceIds, setServiceIds] = useState<string[]>(Array.isArray(cur.service_ids) ? cur.service_ids : []);
  const [showBreakdown, setShowBreakdown] = useState<boolean>(cur.show_breakdown !== false);
  const initialCountriesAll = !Array.isArray(cur.countries) || cur.countries.includes("__all__");
  const [countryScope, setCountryScope] = useState<"all" | "selected">(initialCountriesAll ? "all" : "selected");
  const [countryCodes, setCountryCodes] = useState<string[]>(initialCountriesAll ? [] : (cur.countries ?? []));

  const { data: services } = useQuery({
    queryKey: ["admin-services-picker"],
    queryFn: async () => {
      const { data } = await supabase.from("services").select("id,name,category").eq("active", true).order("category");
      return data ?? [];
    },
  });

  useEffect(() => {
    setEnabled(!!cur.enabled);
    setName(cur.name ?? "VAT");
    setRate(Number(cur.rate ?? 0));
    setServiceScope(cur.applies_to_all_services === false ? "selected" : "all");
    setServiceIds(Array.isArray(cur.service_ids) ? cur.service_ids : []);
    setShowBreakdown(cur.show_breakdown !== false);
    const cAll = !Array.isArray(cur.countries) || cur.countries.includes("__all__");
    setCountryScope(cAll ? "all" : "selected");
    setCountryCodes(cAll ? [] : (cur.countries ?? []));
  }, [settings]); // eslint-disable-line

  const savedServiceIds: string[] = Array.isArray(cur.service_ids) ? cur.service_ids : [];
  const savedCountries: string[] = Array.isArray(cur.countries) ? cur.countries : ["__all__"];
  const sameArr = (a: string[], b: string[]) => a.length === b.length && a.every((x, i) => x === b[i]);
  const dirty =
    enabled !== !!cur.enabled ||
    (name ?? "") !== (cur.name ?? "VAT") ||
    Number(rate) !== Number(cur.rate ?? 0) ||
    showBreakdown !== (cur.show_breakdown !== false) ||
    (serviceScope === "all") !== (cur.applies_to_all_services !== false) ||
    !sameArr([...serviceIds].sort(), [...savedServiceIds].sort()) ||
    (countryScope === "all") !== initialCountriesAll ||
    !sameArr([...countryCodes].sort(), [...(savedCountries.filter(c => c !== "__all__"))].sort());

  async function onSave() {
    try {
      await save({ data: { key: "tax_config", value: {
        enabled, name: name.trim() || "Tax", rate: Number(rate) || 0,
        applies_to_all_services: serviceScope === "all",
        service_ids: serviceScope === "all" ? [] : serviceIds,
        show_breakdown: showBreakdown,
        countries: countryScope === "all" ? ["__all__"] : countryCodes,
      }}});
      toast.success("Tax settings saved");
      qc.invalidateQueries({ queryKey: ["app-settings"] });
    } catch (e: any) { toast.error(e?.message ?? "Failed"); }
  }

  return (
    <Card className="p-5 space-y-4">
      <div>
        <h2 className="font-display text-xl">Tax</h2>
        <p className="text-sm text-muted-foreground">Applied on top of subtotal minus any discount at checkout.</p>
      </div>
      <div className="flex items-center gap-3">
        <Switch checked={enabled} onCheckedChange={(v) => setEnabled(!!v)} />
        <Label>Enable tax</Label>
      </div>
      <div className="grid gap-3 md:grid-cols-2">
        <div><Label>Tax name</Label><Input value={name} onChange={(e) => setName(e.target.value)} placeholder="VAT, GST, Sales Tax" /></div>
        <div><Label>Tax rate (%)</Label><Input type="number" step="0.01" value={rate} onChange={(e) => setRate(Number(e.target.value))} /></div>
      </div>
      <div className="grid gap-3 md:grid-cols-2">
        <div>
          <Label>Apply to services</Label>
          <select className="mt-1 block w-full rounded-md border border-input bg-background px-3 py-2 text-sm" value={serviceScope} onChange={(e) => setServiceScope(e.target.value as any)}>
            <option value="all">All services</option>
            <option value="selected">Selected services</option>
          </select>
        </div>
        {serviceScope === "selected" && (
          <div>
            <Label>Choose services</Label>
            <MultiSelectDropdown
              label="services"
              allLabel="Select services"
              options={(services ?? []).map((s: any) => ({ value: s.id, label: s.name, keywords: s.category ?? "" }))}
              values={serviceIds}
              onChange={setServiceIds}
            />
          </div>
        )}
      </div>
      <div className="grid gap-3 md:grid-cols-2">
        <div>
          <Label>Apply to countries</Label>
          <select className="mt-1 block w-full rounded-md border border-input bg-background px-3 py-2 text-sm" value={countryScope} onChange={(e) => setCountryScope(e.target.value as any)}>
            <option value="all">All countries</option>
            <option value="selected">Selected countries</option>
          </select>
        </div>
        {countryScope === "selected" && (
          <div>
            <Label>Choose countries</Label>
            <MultiSelectDropdown
              label="countries"
              allLabel="Select countries"
              options={COUNTRIES.map(c => ({ value: c.code, label: c.name, keywords: c.code }))}
              values={countryCodes}
              onChange={setCountryCodes}
            />
          </div>
        )}
      </div>
      <div className="flex items-center gap-3">
        <Switch checked={showBreakdown} onCheckedChange={(v) => setShowBreakdown(!!v)} />
        <Label>Show tax breakdown at checkout</Label>
      </div>
      <DirtyFooter dirty={dirty} onSave={onSave} />
    </Card>
  );
}

function WalletCreditCodesCard() {
  const qc = useQueryClient();
  const listFn = useServerFn(adminListWalletCreditCodes);
  const createFn = useServerFn(adminCreateWalletCreditCode);
  const revokeFn = useServerFn(adminRevokeWalletCreditCode);
  const deleteFn = useServerFn(adminDeleteWalletCreditCode);
  const { data: codes } = useQuery({ queryKey: ["wallet-credit-codes"], queryFn: () => listFn() });

  const [open, setOpen] = useState(false);
  const [code, setCode] = useState("");
  const [amount, setAmount] = useState("");
  const [expires, setExpires] = useState("");
  const [confirm, setConfirm] = useState<{ kind: "revoke" | "delete"; id: string; codeText: string } | null>(null);

  function genCode() {
    const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    let s = "";
    for (let i = 0; i < 10; i++) s += alphabet[Math.floor(Math.random() * alphabet.length)];
    return s;
  }

  async function create() {
    try {
      const amt = Number(amount);
      const codeText = code.trim().toUpperCase();
      if (codeText.length < 4) return toast.error("Enter a code (min 4 characters)");
      if (!(amt > 0)) return toast.error("Enter a valid amount");
      if (!expires) return toast.error("Choose an expiry date");
      await createFn({ data: { code: codeText, amount: amt, expires_at: new Date(expires).toISOString() } });
      toast.success("Wallet credit code created");
      setOpen(false); setCode(""); setAmount(""); setExpires("");
      qc.invalidateQueries({ queryKey: ["wallet-credit-codes"] });
    } catch (e: any) { toast.error(e?.message ?? "Failed"); }
  }
  async function doConfirm() {
    if (!confirm) return;
    try {
      if (confirm.kind === "revoke") await revokeFn({ data: { id: confirm.id } });
      else await deleteFn({ data: { id: confirm.id } });
      toast.success(confirm.kind === "revoke" ? "Code deactivated" : "Code deleted");
      setConfirm(null);
      qc.invalidateQueries({ queryKey: ["wallet-credit-codes"] });
    } catch (e: any) { toast.error(e?.message ?? "Failed"); }
  }

  function status(c: any) {
    if (c.revoked_at) return { label: "Deactivated", cls: "bg-red-500/10 text-red-600" };
    if (c.amount_expired || new Date(c.expires_at) <= new Date()) return { label: "Expired", cls: "bg-zinc-500/10 text-zinc-500" };
    if (c.redeemed_by) return { label: "Used", cls: "bg-primary/10 text-primary" };
    return { label: "Active", cls: "bg-green-500/10 text-green-600" };
  }

  return (
    <Card className="p-5 space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="font-display text-xl">Wallet credit codes</h2>
          <p className="text-sm text-muted-foreground">Issue one-time wallet credits with an expiry. Only one user can redeem a code. A code can be deactivated any time before it expires. On deactivation the credit is taken back, and an order is only cancelled if that credit was needed to pay for it.</p>
        </div>
        {!open && <Button size="sm" onClick={() => setOpen(true)}><Plus className="h-4 w-4 mr-1" />New code</Button>}
      </div>
      {open && (
        <div className="grid gap-3 md:grid-cols-4 items-end rounded-md border p-3">
          <div>
            <Label>Code<span className="text-red-500">*</span></Label>
            <div className="flex gap-2">
              <Input value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="Required" />
              <Button type="button" variant="outline" size="icon" onClick={() => setCode(genCode())} title="Generate"><RefreshCw className="h-4 w-4" /></Button>
            </div>
          </div>
          <div><Label>Amount</Label><Input type="number" min={0} step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} /></div>
          <div><Label>Expires at</Label><Input type="datetime-local" value={expires} onChange={(e) => setExpires(e.target.value)} /></div>
          <div className="flex gap-2"><Button onClick={create}>Create</Button><Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button></div>
        </div>
      )}
      <div className="divide-y divide-border">
        {(codes ?? []).length === 0 && <p className="text-sm text-muted-foreground py-3">No codes yet.</p>}
        {(codes ?? []).map((c: any) => {
          const st = status(c);
          const r = c.redeemer;
          const amt = Number(c.amount);
          const isFinal = !!c.revoked_at || !!c.amount_expired || new Date(c.expires_at) <= new Date();
          // While active/used: approximate "left" as min(wallet balance, credited amount); "used" = amount - left
          const walletBal = Number(r?.wallet_balance ?? 0);
          const left = r && !isFinal ? Math.max(0, Math.min(amt, walletBal)) : 0;
          const used = r && !isFinal ? Math.max(0, amt - left) : 0;
          const taken = Number(c.amount_taken ?? 0);
          return (
            <div key={c.id} className="py-3 flex flex-col md:flex-row md:items-center md:justify-between gap-2">
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-mono font-medium">{c.code}</span>
                  <span className={`rounded-full px-2 py-0.5 text-xs ${st.cls}`}>{st.label}</span>
                  <span className="text-sm">${amt.toFixed(2)}</span>
                </div>
                <div className="text-xs text-muted-foreground">
                  Expires {new Date(c.expires_at).toLocaleString()}
                  {r ? (
                    <>
                      {" · Redeemed by "}
                      <span className="font-medium">{`${r.first_name ?? ""} ${r.last_name ?? ""}`.trim() || r.email}</span>
                      {" ("}{r.email}
                      {r.user_code ? ` · ${r.user_code}` : ""}
                      {r.phone ? ` · ${r.phone}` : ""}
                      {r.country ? ` · ${r.country}` : ""}
                      {")"}
                      {c.redeemed_at ? ` on ${new Date(c.redeemed_at).toLocaleString()}` : ""}
                    </>
                  ) : (
                    <> · Not redeemed</>
                  )}
                </div>
                {r && (
                  <div className="text-xs text-muted-foreground mt-0.5">
                    {isFinal
                      ? `Reclaimed from wallet: $${taken.toFixed(2)}`
                      : `Used: $${used.toFixed(2)} · Left: $${left.toFixed(2)}`}
                  </div>
                )}
              </div>
              <div className="flex gap-2">
                {!c.revoked_at && !c.amount_expired && new Date(c.expires_at) > new Date() && (
                  <Button size="sm" variant="outline" onClick={() => setConfirm({ kind: "revoke", id: c.id, codeText: c.code })}><Ban className="h-4 w-4 mr-1" />Deactivate</Button>
                )}
                {(c.amount_expired || new Date(c.expires_at) <= new Date() || c.revoked_at) && (
                  <Button size="sm" variant="ghost" onClick={() => setConfirm({ kind: "delete", id: c.id, codeText: c.code })}><Trash2 className="h-4 w-4 mr-1" />Delete</Button>
                )}
              </div>
            </div>
          );
        })}
      </div>
      <AlertDialog open={!!confirm} onOpenChange={(o) => !o && setConfirm(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{confirm?.kind === "revoke" ? "Deactivate this code?" : "Delete this code?"}</AlertDialogTitle>
            <AlertDialogDescription>
              {confirm?.kind === "revoke"
                ? `Code ${confirm?.codeText} will be deactivated immediately. If it has been redeemed, the credited amount is taken back from that user's wallet, and orders are cancelled only if the credit was needed to fund them. This can't be undone.`
                : `Code ${confirm?.codeText} will be permanently removed from history.`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>No</AlertDialogCancel>
            <AlertDialogAction onClick={doConfirm}>Yes</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  );
}

function RevisionSettingsCard({ settings, save, qc }: any) {
  const cur = settings?.revisions ?? { free_count: 1, paid_count: 2, paid_price: 5 };
  const [free, setFree] = useState<string>(String(cur.free_count ?? 1));
  const [paid, setPaid] = useState<string>(String(cur.paid_count ?? 2));
  const [price, setPrice] = useState<string>(String(cur.paid_price ?? 5));
  useEffect(() => {
    setFree(String(cur.free_count ?? 1));
    setPaid(String(cur.paid_count ?? 2));
    setPrice(String(cur.paid_price ?? 5));
  }, [settings]); // eslint-disable-line

  const dirty =
    Number(free) !== Number(cur.free_count ?? 1) ||
    Number(paid) !== Number(cur.paid_count ?? 2) ||
    Number(price) !== Number(cur.paid_price ?? 5);

  async function submit() {
    try {
      await save({ data: { key: "revisions", value: {
        free_count: Math.max(0, Number(free) || 0),
        paid_count: Math.max(0, Number(paid) || 0),
        paid_price: Math.max(0, Number(price) || 0),
      } } });
      toast.success("Revision settings saved");
      qc.invalidateQueries({ queryKey: ["app-settings"] });
    } catch (e: any) { toast.error(e?.message ?? "Failed"); }
  }

  return (
    <Card className="p-5 space-y-4">
      <div>
        <h2 className="font-display text-xl">Revisions</h2>
        <p className="text-sm text-muted-foreground">Free and paid revision allowance per order, plus the price per paid revision.</p>
      </div>
      <div className="grid gap-3 md:grid-cols-3">
        <div>
          <Label>Free revisions</Label>
          <Input type="number" min={0} value={free} onChange={(e) => setFree(e.target.value)} />
        </div>
        <div>
          <Label>Paid revisions</Label>
          <Input type="number" min={0} value={paid} onChange={(e) => setPaid(e.target.value)} />
        </div>
        <div>
          <Label>Price per paid revision (USD)</Label>
          <Input type="number" min={0} step="0.01" value={price} onChange={(e) => setPrice(e.target.value)} />
        </div>
      </div>
      <DirtyFooter dirty={dirty} onSave={submit} />
    </Card>
  );
}

function WalletLimitsCard({ settings, save, qc }: any) {
  const cur = settings?.wallet_limits ?? { min: 5, max: 7000 };
  const [min, setMin] = useState<string>(String(cur.min ?? 5));
  const [max, setMax] = useState<string>(String(cur.max ?? 7000));
  useEffect(() => {
    setMin(String(cur.min ?? 5));
    setMax(String(cur.max ?? 7000));
  }, [settings]); // eslint-disable-line
  const dirty = Number(min) !== Number(cur.min ?? 5) || Number(max) !== Number(cur.max ?? 7000);

  async function submit() {
    const mn = Math.max(0, Number(min) || 0);
    const mx = Math.max(mn, Number(max) || 0);
    try {
      await save({ data: { key: "wallet_limits", value: { min: mn, max: mx } } });
      toast.success("Wallet limits saved");
      qc.invalidateQueries({ queryKey: ["app-settings"] });
    } catch (e: any) { toast.error(e?.message ?? "Failed"); }
  }

  return (
    <Card className="p-5 space-y-4">
      <div>
        <h2 className="font-display text-xl">Wallet top-up limits</h2>
        <p className="text-sm text-muted-foreground">Minimum and maximum amount a user can add to their wallet in a single top-up.</p>
      </div>
      <div className="grid gap-3 md:grid-cols-2">
        <div>
          <Label>Minimum (USD)</Label>
          <Input type="number" min={0} step="0.01" value={min} onChange={(e) => setMin(e.target.value)} />
        </div>
        <div>
          <Label>Maximum (USD)</Label>
          <Input type="number" min={0} step="0.01" value={max} onChange={(e) => setMax(e.target.value)} />
        </div>
      </div>
      <DirtyFooter dirty={dirty} onSave={submit} />
    </Card>
  );
}

function SessionExpiryCard({ settings, save, qc }: any) {
  const cur = Number(settings?.session_expiry_days ?? 3);
  const [days, setDays] = useState<string>(String(cur));
  useEffect(() => { setDays(String(cur)); }, [settings]); // eslint-disable-line
  const dirty = Number(days) !== cur;

  async function submit() {
    const v = Math.max(1, Math.min(365, Number(days) || 1));
    try {
      await save({ data: { key: "session_expiry_days", value: v } });
      toast.success("Session expiry saved");
      qc.invalidateQueries({ queryKey: ["app-settings"] });
    } catch (e: any) { toast.error(e?.message ?? "Failed"); }
  }

  return (
    <Card className="p-5 space-y-4">
      <div>
        <h2 className="font-display text-xl">User session expiry</h2>
        <p className="text-sm text-muted-foreground">How many days a signed-in user stays logged in before being asked to sign in again.</p>
      </div>
      <div className="grid gap-3 md:grid-cols-3">
        <div>
          <Label>Days</Label>
          <Input type="number" min={1} max={365} value={days} onChange={(e) => setDays(e.target.value)} />
        </div>
      </div>
      <DirtyFooter dirty={dirty} onSave={submit} />
    </Card>
  );
}

// ============ Payments test mode ============

function PaymentsTestModeCard({ settings, save, qc }: any) {
  const enabled = Boolean(settings?.payments_test_mode?.enabled);
  const [pending, setPending] = useState<boolean | null>(null);

  async function toggle(next: boolean) {
    try {
      await save({ data: { key: "payments_test_mode", value: { enabled: next } } });
      toast.success(next ? "Test mode on" : "Test mode off");
      qc.invalidateQueries({ queryKey: ["app-settings"] });
    } catch (e: any) { toast.error(e?.message ?? "Failed"); }
    finally { setPending(null); }
  }

  return (
    <Card className="p-5 space-y-4">
      <div>
        <h2 className="font-display text-xl">Payments test mode</h2>
        <p className="text-sm text-muted-foreground">
          Run wallet top-ups on the payment sandbox so you can walk through the whole flow without real money moving.
          Wallets are still credited, so use it for checks only. Turn it off before users pay for real.
        </p>
      </div>
      <label className="flex items-center gap-3 text-sm">
        <input
          type="checkbox"
          checked={enabled}
          onChange={(e) => setPending(e.target.checked)}
          className="h-4 w-4 accent-current"
        />
        Use test payments
      </label>

      <AlertDialog open={pending !== null} onOpenChange={(o) => { if (!o) setPending(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {pending ? "Turn payments test mode on?" : "Turn payments test mode off?"}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {pending
                ? "Wallet top-ups will run on the payment sandbox. No real money will be taken, but wallets are still credited."
                : "Wallet top-ups will go back to live payments and real money will be charged."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={() => toggle(Boolean(pending))}>Yes, continue</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  );
}


// ============ Email connection ============


function EmailConnectCard({ settings, save, qc }: any) {
  const cur = settings?.email_config ?? {};
  const blank = {
    enabled: false,
    provider: "smtp",
    from_name: "Submit Tasks",
    from_email: "",
    reply_to: "",
    host: "",
    port: "587",
    secure: true,
    username: "",
  };
  const initial = {
    enabled: !!cur.enabled,
    provider: String(cur.provider ?? blank.provider),
    from_name: String(cur.from_name ?? blank.from_name),
    from_email: String(cur.from_email ?? ""),
    reply_to: String(cur.reply_to ?? ""),
    host: String(cur.host ?? ""),
    port: String(cur.port ?? "587"),
    secure: cur.secure !== false,
    username: String(cur.username ?? ""),
  };
  const [form, setForm] = useState(initial);
  useEffect(() => { setForm(initial); }, [settings]); // eslint-disable-line
  const dirty = JSON.stringify(form) !== JSON.stringify(initial);
  const set = (k: string, v: any) => setForm((f) => ({ ...f, [k]: v }));

  async function submit() {
    if (form.enabled && !form.from_email.trim()) {
      toast.error("Add the sender email address first");
      return;
    }
    try {
      await save({
        data: {
          key: "email_config",
          value: {
            ...form,
            from_email: form.from_email.trim(),
            reply_to: form.reply_to.trim(),
            host: form.host.trim(),
            username: form.username.trim(),
            port: Number(form.port) || 587,
          },
        },
      });
      toast.success("Email connection saved");
      qc.invalidateQueries({ queryKey: ["app-settings"] });
    } catch (e: any) { toast.error(e?.message ?? "Failed"); }
  }

  return (
    <Card className="p-5 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-display text-xl">Email connection</h2>
          <p className="text-sm text-muted-foreground">
            Connect the mailbox Submit Tasks uses to email users automatically (receipts, deliveries, delayed submissions).
            For Gmail, use host smtp.gmail.com, port 465 or 587, your Gmail address as the username, and a Google App Password.
          </p>
        </div>
        <label className="flex items-center gap-2 text-sm">
          <Switch checked={form.enabled} onCheckedChange={(v) => set("enabled", v)} />
          {form.enabled ? "Enabled" : "Disabled"}
        </label>
      </div>

      <div className="grid gap-3 md:grid-cols-2">
        <div>
          <Label>Provider</Label>
          <select
            className="mt-1 h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
            value={form.provider}
            onChange={(e) => set("provider", e.target.value)}
          >
            <option value="smtp">SMTP (Gmail, Outlook, custom)</option>
            <option value="resend">Resend API</option>
          </select>
        </div>
        <div>
          <Label>Sender name</Label>
          <Input value={form.from_name} onChange={(e) => set("from_name", e.target.value)} placeholder="Submit Tasks" />
        </div>
        <div>
          <Label>Sender email</Label>
          <Input type="email" value={form.from_email} onChange={(e) => set("from_email", e.target.value)} placeholder="support@yourdomain.com" />
        </div>
        <div>
          <Label>Reply to (optional)</Label>
          <Input type="email" value={form.reply_to} onChange={(e) => set("reply_to", e.target.value)} placeholder="support@yourdomain.com" />
        </div>
        {form.provider === "smtp" && (
          <>
            <div>
              <Label>SMTP host</Label>
              <Input value={form.host} onChange={(e) => set("host", e.target.value)} placeholder="smtp.gmail.com" />
            </div>
            <div>
              <Label>SMTP port</Label>
              <Input type="number" value={form.port} onChange={(e) => set("port", e.target.value)} placeholder="587" />
            </div>
            <div>
              <Label>SMTP username</Label>
              <Input value={form.username} onChange={(e) => set("username", e.target.value)} placeholder="you@gmail.com" />
            </div>
            <div className="flex items-end">
              <label className="flex items-center gap-2 text-sm">
                <Switch checked={form.secure} onCheckedChange={(v) => set("secure", v)} />
                Use a secure connection (TLS)
              </label>
            </div>
          </>
        )}
      </div>

      <p className="rounded-md border border-border bg-muted/40 p-3 text-xs text-muted-foreground">
        Password safety: the app password or API key is never stored here. Ask in chat to save it and it is kept as an encrypted
        secret on the server, then this connection starts sending automatically.
      </p>

      <DirtyFooter dirty={dirty} onSave={submit} />
    </Card>
  );
}

// ============ Pause orders ============

function DirtyFooter({ dirty, onSave }: { dirty: boolean; onSave: () => void }) {
  return (
    <div className="flex items-center gap-3">
      <Button onClick={onSave} disabled={!dirty}>{dirty ? "Save changes" : "Saved"}</Button>
      {dirty && <span className="text-xs text-orange-600 dark:text-orange-400">Unsaved changes</span>}
    </div>
  );
}

// ============ Shared helpers for scoped restrictions ============

function useServiceOptions() {
  const { data } = useQuery({
    queryKey: ["settings-services"],
    queryFn: async () => {
      const { data } = await supabase.from("services").select("id,name,category").eq("active", true).order("category");
      return data ?? [];
    },
  });
  return useMemo(
    () => (data ?? []).map((s: any) => ({ value: s.id, label: `${s.name}`, keywords: s.category ?? "" })),
    [data],
  );
}

function ScopePicker({ entry, onChange, options }: any) {
  const scope = entry.scope === "services" ? "services" : "all";
  return (
    <div className="grid gap-3 md:grid-cols-2">
      <div>
        <Label>Applies to</Label>
        <select
          value={scope}
          onChange={(e) => onChange({ ...entry, scope: e.target.value, service_ids: e.target.value === "all" ? [] : entry.service_ids ?? [] })}
          className="h-9 w-full rounded-md border border-border bg-background px-2 text-sm"
        >
          <option value="all">All services</option>
          <option value="services">Select services</option>
        </select>
      </div>
      {scope === "services" && (
        <div className="min-w-0">
          <Label>Services</Label>
          <MultiSelectDropdown
            label="services"
            options={options}
            values={entry.service_ids ?? []}
            onChange={(next: string[]) => onChange({ ...entry, service_ids: next })}
            allLabel="Select services"
          />
        </div>
      )}
    </div>
  );
}

function entrySummary(entry: any, options: any[]) {
  if (entry.scope !== "services") return "All services";
  const ids: string[] = entry.service_ids ?? [];
  if (ids.length === 0) return "No service selected";
  const names = ids.map((id) => options.find((o) => o.value === id)?.label ?? "Service");
  return names.length <= 2 ? names.join(", ") : `${names.slice(0, 2).join(", ")} +${names.length - 2} more`;
}

function CollapsibleSection({ title, description, right, children, defaultOpen = false }: any) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <Card className="p-5">
      <div className="flex items-start justify-between gap-3">
        <button type="button" onClick={() => setOpen(!open)} className="flex min-w-0 flex-1 items-start gap-2 text-left">
          <ChevronDown className={cn("mt-1 h-4 w-4 shrink-0 transition-transform", !open && "-rotate-90")} />
          <span className="min-w-0">
            <span className="block font-display text-xl">{title}</span>
            <span className="block text-sm text-muted-foreground">{description}</span>
          </span>
        </button>
        {right}
      </div>
      {open && <div className="mt-4 space-y-4">{children}</div>}
    </Card>
  );
}

function normalisePause(value: any): any[] {
  if (!value) return [];
  if (Array.isArray(value.entries)) return value.entries;
  if (value.until !== undefined || value.message !== undefined) {
    return [{ scope: "all", service_ids: [], until: value.until ?? null, message: value.message ?? "" }];
  }
  return [];
}

function normaliseCaps(value: any): any[] {
  if (!value) return [];
  if (Array.isArray(value.entries)) return value.entries;
  const legacy = ["per_day", "per_week", "per_month", "per_year"].some((k) => Number(value[k]) > 0);
  if (legacy) return [{ scope: "all", service_ids: [], ...value }];
  return [];
}

function PauseCard({ settings, save, qc }: any) {
  const options = useServiceOptions();
  const cur = settings?.orders_pause ?? {};
  const [enabled, setEnabled] = useState(!!cur.enabled);
  const [entries, setEntries] = useState<any[]>(normalisePause(cur));
  const [openIdx, setOpenIdx] = useState<number | null>(0);

  useEffect(() => {
    const c = settings?.orders_pause ?? {};
    setEnabled(!!c.enabled);
    setEntries(normalisePause(c));
  }, [settings]); // eslint-disable-line

  const dirty =
    enabled !== !!cur.enabled ||
    JSON.stringify(entries) !== JSON.stringify(normalisePause(cur));

  function update(i: number, next: any) {
    setEntries((cur) => cur.map((e, idx) => (idx === i ? next : e)));
  }

  async function submit() {
    try {
      await save({ data: { key: "orders_pause", value: {
        enabled,
        entries: entries.map((e) => ({
          scope: e.scope === "services" ? "services" : "all",
          service_ids: e.scope === "services" ? (e.service_ids ?? []) : [],
          until: e.until ? new Date(String(e.until).slice(0, 10) + "T23:59:59").toISOString() : null,
          message: e.message || "We are at task overload right now. Please try again in a day or two.",
        })),
      } } });
      toast.success("Pause settings saved");
      qc.invalidateQueries({ queryKey: ["app-settings"] });
    } catch (e: any) { toast.error(e?.message ?? "Failed"); }
  }

  return (
    <CollapsibleSection
      defaultOpen
      title="Pause new orders"
      description='Show a "task overload" message so users cannot place new orders.'
      right={<Switch checked={enabled} onCheckedChange={setEnabled} />}
    >
      {entries.length === 0 && (
        <p className="text-sm text-muted-foreground">No pause rule yet. Add one to choose which services are paused.</p>
      )}
      <div className="space-y-3">
        {entries.map((e, i) => {
          const open = openIdx === i;
          return (
            <div key={i} className="rounded-md border border-border">
              <div className="flex items-center justify-between gap-2 p-3">
                <button type="button" onClick={() => setOpenIdx(open ? null : i)} className="flex min-w-0 flex-1 items-center gap-2 text-left">
                  <ChevronDown className={cn("h-4 w-4 shrink-0 transition-transform", !open && "-rotate-90")} />
                  <span className="min-w-0">
                    <span className="block break-words text-sm font-medium">{entrySummary(e, options)}</span>
                    <span className="block text-xs text-muted-foreground">
                      {e.until ? `Reopens ${String(e.until).slice(0, 10)}` : "Paused indefinitely"}
                    </span>
                  </span>
                </button>
                <Button size="icon" variant="ghost" className="text-destructive" aria-label="Remove rule"
                  onClick={() => setEntries((c) => c.filter((_, idx) => idx !== i))}>
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
              {open && (
                <div className="space-y-3 border-t border-border p-3">
                  <ScopePicker entry={e} onChange={(n: any) => update(i, n)} options={options} />
                  <div className="grid gap-3 md:grid-cols-2">
                    <div>
                      <Label>Reopen date (optional)</Label>
                      <Input type="date" value={e.until ? String(e.until).slice(0, 10) : ""} onChange={(ev) => update(i, { ...e, until: ev.target.value || null })} />
                      <p className="mt-1 text-xs text-muted-foreground">Leave empty to pause indefinitely.</p>
                    </div>
                    <div>
                      <Label>Message shown to users</Label>
                      <Textarea rows={2} value={e.message ?? ""} onChange={(ev) => update(i, { ...e, message: ev.target.value })} />
                    </div>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
      <Button size="sm" variant="outline" onClick={() => { setEntries((c) => [...c, { scope: "all", service_ids: [], until: null, message: "" }]); setOpenIdx(entries.length); }}>
        <Plus className="mr-1 h-4 w-4" /> Add restriction
      </Button>
      <DirtyFooter dirty={dirty} onSave={submit} />
    </CollapsibleSection>
  );
}

// ============ Order caps ============

const CAP_KEYS = ["per_day", "per_week", "per_month", "per_year"] as const;

function OrderCapsCard({ settings, save, qc }: any) {
  const options = useServiceOptions();
  const cur = settings?.order_caps ?? {};
  const [entries, setEntries] = useState<any[]>(normaliseCaps(cur));
  const [openIdx, setOpenIdx] = useState<number | null>(0);

  useEffect(() => { setEntries(normaliseCaps(settings?.order_caps ?? {})); }, [settings]); // eslint-disable-line

  const dirty = JSON.stringify(entries) !== JSON.stringify(normaliseCaps(cur));

  function update(i: number, next: any) {
    setEntries((cur) => cur.map((e, idx) => (idx === i ? next : e)));
  }

  async function submit() {
    try {
      await save({ data: { key: "order_caps", value: {
        entries: entries.map((e) => ({
          scope: e.scope === "services" ? "services" : "all",
          service_ids: e.scope === "services" ? (e.service_ids ?? []) : [],
          per_day: Number(e.per_day) || 0,
          per_week: Number(e.per_week) || 0,
          per_month: Number(e.per_month) || 0,
          per_year: Number(e.per_year) || 0,
        })),
      } } });
      toast.success("Order caps saved");
      qc.invalidateQueries({ queryKey: ["app-settings"] });
    } catch (e: any) { toast.error(e?.message ?? "Failed"); }
  }

  return (
    <CollapsibleSection
      title="Order caps"
      description="Limit how many orders can be placed, for all services or only selected ones."
    >
      {entries.length === 0 && (
        <p className="text-sm text-muted-foreground">No cap yet. Add one to limit orders per day, week, month or year.</p>
      )}
      <div className="space-y-3">
        {entries.map((e, i) => {
          const open = openIdx === i;
          const set = CAP_KEYS.filter((k) => Number(e[k]) > 0).map((k) => `${e[k]}/${k.replace("per_", "")}`).join(", ");
          return (
            <div key={i} className="rounded-md border border-border">
              <div className="flex items-center justify-between gap-2 p-3">
                <button type="button" onClick={() => setOpenIdx(open ? null : i)} className="flex min-w-0 flex-1 items-center gap-2 text-left">
                  <ChevronDown className={cn("h-4 w-4 shrink-0 transition-transform", !open && "-rotate-90")} />
                  <span className="min-w-0">
                    <span className="block break-words text-sm font-medium">{entrySummary(e, options)}</span>
                    <span className="block text-xs text-muted-foreground">{set || "No cap set"}</span>
                  </span>
                </button>
                <Button size="icon" variant="ghost" className="text-destructive" aria-label="Remove cap"
                  onClick={() => setEntries((c) => c.filter((_, idx) => idx !== i))}>
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
              {open && (
                <div className="space-y-3 border-t border-border p-3">
                  <ScopePicker entry={e} onChange={(n: any) => update(i, n)} options={options} />
                  <div className="grid gap-3 md:grid-cols-4">
                    {CAP_KEYS.map((k) => (
                      <div key={k}>
                        <Label className="capitalize">{k.replace("per_", "Per ")}</Label>
                        <Input
                          type="number"
                          min={0}
                          placeholder=""
                          value={e[k] == null || Number(e[k]) === 0 ? "" : String(e[k])}
                          onChange={(ev) => update(i, { ...e, [k]: ev.target.value })}
                        />
                      </div>
                    ))}
                  </div>
                  <p className="text-xs text-muted-foreground">Leave a box blank to disable that cap.</p>
                </div>
              )}
            </div>
          );
        })}
      </div>
      <Button size="sm" variant="outline" onClick={() => { setEntries((c) => [...c, { scope: "all", service_ids: [], per_day: "", per_week: "", per_month: "", per_year: "" }]); setOpenIdx(entries.length); }}>
        <Plus className="mr-1 h-4 w-4" /> Add cap
      </Button>
      <DirtyFooter dirty={dirty} onSave={submit} />
    </CollapsibleSection>
  );
}


// ============ Upload size limits ============

const LIMIT_LABELS: Record<string, string> = {
  image: "Images (MB)",
  audio: "Audio (MB)",
  video: "Video (MB)",
  document: "Documents (MB)",
  spreadsheet: "Spreadsheets (MB)",
  file: "Other files (MB)",
};

function UploadLimitsCard({ settings, save, qc }: any) {
  const def = { image: 25, audio: 200, video: 500, document: 50, spreadsheet: 50, file: 100 };
  const cur = settings?.upload_limits_mb ?? def;
  const [limits, setLimits] = useState<Record<string, number>>(cur);
  useEffect(() => { setLimits(settings?.upload_limits_mb ?? def); }, [settings]); // eslint-disable-line

  const dirty = Object.keys(LIMIT_LABELS).some((k) => Number(limits[k] ?? 0) !== Number((cur as any)[k] ?? 0));

  async function submit() {
    try {
      const clean: Record<string, number> = {};
      for (const k of Object.keys(LIMIT_LABELS)) clean[k] = Math.max(1, Number(limits[k]) || 1);
      await save({ data: { key: "upload_limits_mb", value: clean } });
      toast.success("Upload limits saved");
      qc.invalidateQueries({ queryKey: ["app-settings"] });
    } catch (e: any) { toast.error(e?.message ?? "Failed"); }
  }

  return (
    <Card className="p-5 space-y-4">
      <div>
        <h2 className="font-display text-xl">Attachment size limits</h2>
        <p className="text-sm text-muted-foreground">Maximum file size a user can upload for each attachment type. Click Save to apply changes.</p>
      </div>
      <div className="grid gap-3 md:grid-cols-3">
        {Object.entries(LIMIT_LABELS).map(([k, label]) => (
          <div key={k}>
            <Label>{label}</Label>
            <Input type="number" min={1} value={limits[k] ?? 1} onChange={(e) => setLimits({ ...limits, [k]: Number(e.target.value) })} />
          </div>
        ))}
      </div>
      <DirtyFooter dirty={dirty} onSave={submit} />
    </Card>
  );
}


// ============ Notification sounds ============

const SOUND_KINDS: { key: string; label: string }[] = [
  { key: "order_message", label: "New order message" },
  { key: "support_ticket", label: "New support ticket" },
  { key: "bug_report", label: "Bug report / ticket reply" },
];

function NotificationSoundsCard({ settings, save, qc }: any) {
  const cur = (settings?.notification_sounds ?? {}) as Record<string, string | null>;
  const [busy, setBusy] = useState<string | null>(null);

  async function uploadTone(kind: string, file: File) {
    setBusy(kind);
    try {
      const path = `_admin/tones/${kind}-${Date.now()}-${file.name.replace(/[^\w.\-]+/g, "_")}`;
      const { error } = await supabase.storage.from("order-uploads").upload(path, file, { upsert: true });
      if (error) throw error;
      const next = { ...cur, [kind]: path };
      await save({ data: { key: "notification_sounds", value: next } });
      toast.success("Tone saved");
      qc.invalidateQueries({ queryKey: ["app-settings"] });
    } catch (e: any) { toast.error(e?.message ?? "Upload failed"); }
    finally { setBusy(null); }
  }

  async function clearTone(kind: string) {
    const path = cur[kind];
    if (path) await supabase.storage.from("order-uploads").remove([path]).catch(() => {});
    const next = { ...cur, [kind]: null };
    await save({ data: { key: "notification_sounds", value: next } });
    qc.invalidateQueries({ queryKey: ["app-settings"] });
  }

  async function play(path: string) {
    const { data, error } = await supabase.storage.from("order-uploads").createSignedUrl(path, 300);
    if (error || !data) return toast.error("Cannot play");
    const a = new Audio(data.signedUrl);
    a.play().catch(() => toast.error("Playback blocked"));
  }

  async function requestPush() {
    if (!("Notification" in window)) return toast.error("Not supported");
    const p = await Notification.requestPermission();
    if (p === "granted") toast.success("Push notifications enabled");
    else toast.error("Permission denied");
  }

  return (
    <Card className="p-5 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-display text-xl">Notification sounds</h2>
          <p className="text-sm text-muted-foreground">Upload a custom tone for each event. Plays when the admin panel is open. Enable browser push to hear alerts even in background.</p>
        </div>
        <Button variant="outline" size="sm" onClick={requestPush}>Enable browser push</Button>
      </div>
      <div className="space-y-2">
        {SOUND_KINDS.map((s) => {
          const path = cur[s.key];
          return (
            <div key={s.key} className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border p-3">
              <div className="min-w-0">
                <p className="font-medium">{s.label}</p>
                <p className="text-xs text-muted-foreground truncate">{path ? path.split("/").pop() : "Default sound"}</p>
              </div>
              <div className="flex items-center gap-2">
                {path && <Button size="sm" variant="outline" onClick={() => play(path)}><Play className="h-3 w-3 mr-1" />Preview</Button>}
                <label className="inline-flex">
                  <input type="file" accept="audio/*" className="hidden" onChange={(e) => e.target.files?.[0] && uploadTone(s.key, e.target.files[0])} />
                  <span className="inline-flex items-center gap-1 rounded-md border border-input px-3 py-1.5 text-sm cursor-pointer hover:bg-secondary">
                    <Upload className="h-3 w-3" />{busy === s.key ? "Uploading…" : path ? "Replace" : "Upload"}
                  </span>
                </label>
                {path && <Button size="sm" variant="ghost" onClick={() => clearTone(s.key)}><Trash2 className="h-3 w-3" /></Button>}
              </div>
            </div>
          );
        })}
      </div>
    </Card>
  );
}

// ============ Files ============

function rangeFor(preset: Preset, from: string, to: string) {
  const now = new Date();
  const end = new Date(now); end.setHours(23, 59, 59, 999);
  if (preset === "week") {
    const s = new Date(end); s.setDate(s.getDate() - 6); s.setHours(0, 0, 0, 0);
    return { from: s.toISOString(), to: end.toISOString() };
  }
  if (preset === "month") {
    const s = new Date(end); s.setDate(s.getDate() - 29); s.setHours(0, 0, 0, 0);
    return { from: s.toISOString(), to: end.toISOString() };
  }
  if (preset === "year") {
    const s = new Date(end); s.setFullYear(s.getFullYear() - 1); s.setHours(0, 0, 0, 0);
    return { from: s.toISOString(), to: end.toISOString() };
  }
  return {
    from: from ? new Date(from + "T00:00:00").toISOString() : undefined,
    to: to ? new Date(to + "T23:59:59").toISOString() : undefined,
  };
}

function humanSize(bytes: number) {
  if (!bytes) return "—";
  const units = ["B", "KB", "MB", "GB"];
  let i = 0, n = bytes;
  while (n >= 1024 && i < units.length - 1) { n /= 1024; i++; }
  return `${n.toFixed(1)} ${units[i]}`;
}

function FilesCard() {
  const qc = useQueryClient();
  const list = useServerFn(adminListStorageFiles);
  const del = useServerFn(adminDeleteStorageFiles);
  const [preset, setPreset] = useState<Preset>("month");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [showAllFiles, setShowAllFiles] = useState(false);
  const range = useMemo(() => rangeFor(preset, from, to), [preset, from, to]);
  const { data: files, isFetching } = useQuery({
    queryKey: ["admin-files", range.from, range.to],
    queryFn: () => list({ data: { ...range, limit: 500 } }),
  });

  const total = (files ?? []).reduce((s: number, f: any) => s + Number(f.size || 0), 0);

  async function bulkDelete() {
    if (selected.size === 0) return;
    if (!confirm(`Delete ${selected.size} file(s)? This cannot be undone.`)) return;
    try {
      await del({ data: { paths: Array.from(selected) } });
      toast.success("Files deleted");
      setSelected(new Set());
      qc.invalidateQueries({ queryKey: ["admin-files"] });
    } catch (e: any) { toast.error(e?.message ?? "Delete failed"); }
  }

  return (
    <Card className="p-5 space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="font-display text-xl">Uploaded files</h2>
          <p className="text-sm text-muted-foreground">
            {(files?.length ?? 0)} file{(files?.length ?? 0) === 1 ? "" : "s"} · {humanSize(total)} total
          </p>
        </div>
        <Button size="sm" variant="outline" onClick={() => qc.invalidateQueries({ queryKey: ["admin-files"] })}>
          <RefreshCw className="h-3 w-3 mr-1" /> Refresh
        </Button>
      </div>

      <div className="flex flex-wrap items-end gap-2">
        {(["week", "month", "year", "custom"] as Preset[]).map((p) => (
          <Button key={p} size="sm" variant={preset === p ? "default" : "outline"} onClick={() => setPreset(p)}>
            {p === "week" ? "Last week" : p === "month" ? "Last month" : p === "year" ? "Last year" : "Custom"}
          </Button>
        ))}
        {preset === "custom" && (
          <>
            <div><Label className="text-xs">From</Label><Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></div>
            <div><Label className="text-xs">To</Label><Input type="date" value={to} onChange={(e) => setTo(e.target.value)} /></div>
          </>
        )}
        <div className="ml-auto flex items-center gap-2">
          <Button size="sm" variant="destructive" disabled={selected.size === 0} onClick={bulkDelete}>
            <Trash2 className="h-3 w-3 mr-1" /> Delete {selected.size > 0 ? `(${selected.size})` : ""}
          </Button>
        </div>
      </div>

      <div className="overflow-x-auto rounded-md border border-border">
        <table className="w-full text-sm">
          <thead className="bg-secondary/40">
            <tr>
              <th className="p-2 text-left w-10"></th>
              <th className="p-2 text-left">File</th>
              <th className="p-2 text-left">Size</th>
              <th className="p-2 text-left">Uploaded</th>
            </tr>
          </thead>
          <tbody>
            {isFetching && (!files || files.length === 0) && (
              <tr><td colSpan={4} className="p-6 text-center text-muted-foreground">Loading…</td></tr>
            )}
            {(showAllFiles ? (files ?? []) : (files ?? []).slice(0, 3)).map((f: any) => (
              <tr key={f.path} className="border-t border-border">
                <td className="p-2">
                  <input
                    type="checkbox"
                    checked={selected.has(f.path)}
                    onChange={(e) => {
                      const n = new Set(selected);
                      if (e.target.checked) n.add(f.path); else n.delete(f.path);
                      setSelected(n);
                    }}
                  />
                </td>
                <td className="p-2">
                  <div className="flex items-start justify-between gap-2">
                    <p className="break-all min-w-0">{f.name}</p>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button size="icon" variant="ghost" className="h-6 w-6 shrink-0" aria-label="File details">
                          <MoreVertical className="h-3.5 w-3.5" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end" className="max-w-[320px]">
                        <DropdownMenuItem
                          onClick={() => {
                            navigator.clipboard?.writeText(f.path).then(
                              () => toast.success("Storage path copied"),
                              () => toast.info(f.path),
                            );
                          }}
                          className="flex-col items-start gap-1"
                        >
                          <span className="text-xs uppercase tracking-wide text-muted-foreground">Storage path (internal)</span>
                          <span className="text-xs break-all">{f.path}</span>
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>
                </td>
                <td className="p-2">{humanSize(Number(f.size))}</td>
                <td className="p-2 text-xs text-muted-foreground">{f.created_at ? new Date(f.created_at).toLocaleString() : "—"}</td>
              </tr>
            ))}
            {(!isFetching && (files?.length ?? 0) === 0) && (
              <tr><td colSpan={4} className="p-6 text-center text-muted-foreground">No files in range.</td></tr>
            )}
          </tbody>
        </table>
      </div>
      {(files?.length ?? 0) > 3 && (
        <div>
          <Button variant="outline" size="sm" onClick={() => setShowAllFiles(v => !v)} className="border-destructive text-destructive hover:bg-destructive/10 hover:text-destructive">
            {showAllFiles ? "Minimize" : `See all (${files?.length ?? 0})`}
          </Button>
        </div>
      )}
    </Card>
  );
}

