import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

async function assertAdmin(supabase: any, userId: string) {
  const { data } = await supabase.rpc("has_role", { _user_id: userId, _role: "admin" as any });
  if (!data) throw new Error("Forbidden");
}

export const adminListOrders = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context.supabase, context.userId);
    const { data, error } = await context.supabase
      .from("orders")
      .select("id, order_code, service_name, user_id, price, status, expected_delivery, created_at")
      .order("created_at", { ascending: false })
      .limit(200);
    if (error) throw new Error(error.message);
    return data ?? [];
  });

export const adminListUsers = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context.supabase, context.userId);
    const { data, error } = await context.supabase
      .from("profiles")
      .select("id, user_code, first_name, last_name, email, country, wallet_balance, created_at")
      .order("created_at", { ascending: false })
      .limit(500);
    if (error) throw new Error(error.message);
    return data ?? [];
  });

const UpdateOrderInput = z.object({
  orderId: z.string().uuid(),
  status: z.enum(["ordered","in_progress","waiting_for_client","completed","revision_requested","revision_in_progress","cancelled","archived"]).optional(),
  expected_delivery: z.string().optional(),
});
export const adminUpdateOrder = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => UpdateOrderInput.parse(i))
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId);
    const patch: any = {};
    if (data.status) patch.status = data.status;
    if (data.expected_delivery) patch.expected_delivery = data.expected_delivery;
    const { error } = await context.supabase.from("orders").update(patch).eq("id", data.orderId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

const UpsertServiceInput = z.object({
  id: z.string().uuid().optional(),
  category: z.string().min(1),
  name: z.string().min(1),
  slug: z.string().min(1),
  pricing_model: z.enum(["per_word","per_minute","per_slide","per_page","per_email","per_design","per_project"]),
  unit_price: z.number().nonnegative(),
  delivery_days: z.number().int().positive(),
  active: z.boolean().default(true),
  description: z.string().optional().default(""),
});
export const adminUpsertService = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => UpsertServiceInput.parse(i))
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId);
    if (data.id) {
      const { error } = await context.supabase.from("services").update(data).eq("id", data.id);
      if (error) throw new Error(error.message);
    } else {
      const { error } = await context.supabase.from("services").insert(data);
      if (error) throw new Error(error.message);
    }
    return { ok: true };
  });

export const adminStats = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context.supabase, context.userId);
    const today = new Date(); today.setHours(0,0,0,0);
    const { data: orders } = await context.supabase.from("orders").select("status, price, created_at").limit(2000);
    const { data: txs } = await context.supabase.from("wallet_transactions").select("amount, type").limit(2000);
    const todayCount = (orders ?? []).filter(o => new Date(o.created_at) >= today).length;
    const inProgress = (orders ?? []).filter(o => o.status === "in_progress").length;
    const completed = (orders ?? []).filter(o => o.status === "completed").length;
    const pendingRev = (orders ?? []).filter(o => o.status === "revision_requested").length;
    const revenue = (orders ?? []).reduce((s, o) => s + Number(o.price || 0), 0);
    const deposits = (txs ?? []).filter(t => t.type === "deposit").reduce((s, t) => s + Number(t.amount || 0), 0);
    return { todayCount, inProgress, completed, pendingRev, revenue, deposits };
  });

export const promoteSelfToAdmin = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    // Allowed only if there are ZERO admins in the system (bootstrap).
    const { count } = await context.supabase
      .from("user_roles").select("*", { count: "exact", head: true }).eq("role", "admin");
    if ((count ?? 0) > 0) throw new Error("Admin already exists");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin.from("user_roles").insert({ user_id: context.userId, role: "admin" });
    if (error) throw new Error(error.message);
    return { ok: true };
  });
