import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

async function assertAdmin(supabase: any, userId: string) {
  const { data } = await supabase.from("user_roles").select("id").eq("user_id", userId).eq("role", "admin" as any).maybeSingle();
  if (!data) throw new Error("Forbidden");
}

// ============= Settings CRUD =============

export const getAppSettings = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase.from("app_settings").select("key,value,updated_at");
    if (error) throw new Error(error.message);
    const map: Record<string, any> = {};
    for (const r of data ?? []) map[(r as any).key] = (r as any).value;
    return map;
  });

const UpdateInput = z.object({
  key: z.enum([
    "orders_pause",
    "order_caps",
    "upload_limits_mb",
    "notification_sounds",
    "tax_config",
    "revisions",
    "wallet_limits",
    "session_expiry_days",
    "email_config",
    "flutterwave_config",
    "payments_test_mode",

  ]),
  value: z.any(),
});

export const updateAppSetting = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => UpdateInput.parse(i))
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId);
    const { error } = await context.supabase
      .from("app_settings")
      .upsert({ key: data.key, value: data.value, updated_at: new Date().toISOString() });
    if (error) throw new Error(error.message);
    return { ok: true };
  });

// ============= File management =============

const ListFilesInput = z.object({
  from: z.string().optional(),
  to: z.string().optional(),
  limit: z.number().int().min(1).max(2000).default(500),
});

export const adminListStorageFiles = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => ListFilesInput.parse(i ?? {}))
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    // List recursively by walking two levels (userId/serviceSlug/*) — sufficient for order-uploads.
    const out: { path: string; name: string; size: number; created_at: string | null; mime: string | null }[] = [];
    async function walk(prefix: string, depth: number) {
      const { data: items, error } = await supabaseAdmin.storage.from("order-uploads").list(prefix, { limit: 1000, sortBy: { column: "created_at", order: "desc" } });
      if (error) return;
      for (const it of items ?? []) {
        const p = prefix ? `${prefix}/${it.name}` : it.name;
        // Folders have no metadata.size
        if ((it as any).id == null && depth < 3) {
          await walk(p, depth + 1);
        } else {
          const md = (it as any).metadata ?? {};
          out.push({
            path: p,
            name: it.name,
            size: Number(md.size ?? 0),
            created_at: (it as any).created_at ?? md.lastModified ?? null,
            mime: md.mimetype ?? null,
          });
        }
      }
    }
    await walk("", 0);
    const from = data.from ? new Date(data.from).getTime() : 0;
    const to = data.to ? new Date(data.to).getTime() : Infinity;
    const filtered = out.filter((f) => {
      if (!f.created_at) return true;
      const t = new Date(f.created_at).getTime();
      return t >= from && t <= to;
    });
    filtered.sort((a, b) => new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime());
    return filtered.slice(0, data.limit);
  });

const DeleteFilesInput = z.object({ paths: z.array(z.string()).min(1).max(200) });

export const adminDeleteStorageFiles = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => DeleteFilesInput.parse(i))
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin.storage.from("order-uploads").remove(data.paths);
    if (error) throw new Error(error.message);
    return { ok: true, deleted: data.paths.length };
  });

const SignInput = z.object({ path: z.string().min(1) });
export const adminSignStorageFile = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => SignInput.parse(i))
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId);
    const { data: signed, error } = await context.supabase.storage.from("order-uploads").createSignedUrl(data.path, 300);
    if (error || !signed) throw new Error(error?.message ?? "Sign failed");
    return { url: signed.signedUrl };
  });

// ============= Order pause / caps evaluation =============

const OVERLOAD = "We are at task overload right now. Please try again in a day or two.";

type ScopeEntry = { scope?: string; service_ids?: string[] };

function entryApplies(entry: ScopeEntry, serviceId?: string | null) {
  if (!entry) return false;
  if (entry.scope !== "services") return true;
  const ids = Array.isArray(entry.service_ids) ? entry.service_ids : [];
  if (ids.length === 0) return false;
  return !!serviceId && ids.includes(serviceId);
}

// Normalise both the legacy single-object shape and the new entries array.
export function pauseEntries(value: any): any[] {
  if (!value) return [];
  if (Array.isArray(value.entries)) return value.entries;
  if (value.until !== undefined || value.message !== undefined) {
    return [{ scope: "all", service_ids: [], until: value.until ?? null, message: value.message ?? "" }];
  }
  return [];
}

export function capEntries(value: any): any[] {
  if (!value) return [];
  if (Array.isArray(value.entries)) return value.entries;
  const legacy = ["per_day", "per_week", "per_month", "per_year"].some((k) => Number(value[k]) > 0);
  if (legacy) return [{ scope: "all", service_ids: [], ...value }];
  return [];
}

// Helper used by createOrder to decide whether to accept a new order.
export async function assertOrdersOpen(supabase: any, serviceId?: string | null) {
  const { data } = await supabase.from("app_settings").select("key,value").in("key", ["orders_pause", "order_caps"]);
  const map: Record<string, any> = {};
  for (const r of data ?? []) map[(r as any).key] = (r as any).value;

  const pause = map.orders_pause ?? {};
  if (pause.enabled) {
    for (const e of pauseEntries(pause)) {
      if (!entryApplies(e, serviceId)) continue;
      if (e.enabled === false) continue;
      const until = e.until ? new Date(e.until).getTime() : 0;
      if (!e.until || until > Date.now()) throw new Error(e.message || pause.message || OVERLOAD);
    }
  }

  const now = new Date();
  const day = new Date(now); day.setHours(0, 0, 0, 0);
  const week = new Date(now); week.setDate(week.getDate() - 6); week.setHours(0, 0, 0, 0);
  const month = new Date(now); month.setDate(1); month.setHours(0, 0, 0, 0);
  const year = new Date(now); year.setMonth(0, 1); year.setHours(0, 0, 0, 0);

  async function countSince(iso: string, ids: string[] | null) {
    let q = supabase.from("orders").select("id", { count: "exact", head: true }).gte("created_at", iso).neq("status", "rejected");
    if (ids && ids.length > 0) q = q.in("service_id", ids);
    const { count } = await q;
    return count ?? 0;
  }

  for (const e of capEntries(map.order_caps)) {
    if (!entryApplies(e, serviceId)) continue;
    const ids = e.scope === "services" ? (e.service_ids ?? []) : null;
    const checks: [string, Date][] = [
      [e.per_day, day], [e.per_week, week], [e.per_month, month], [e.per_year, year],
    ].map(([v, d]) => [v as any, d as Date]) as any;
    for (const [limit, since] of checks) {
      const n = Number(limit);
      if (n > 0 && (await countSince((since as Date).toISOString(), ids)) >= n) throw new Error(OVERLOAD);
    }
  }
}

