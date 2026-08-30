import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { TOPUP_AMOUNTS, TOPUP_CURRENCY, makeFundingId } from "@/lib/topups";

async function assertAdmin(supabase: any, userId: string) {
  const { data } = await supabase.rpc("has_role", { _user_id: userId, _role: "admin" });
  if (!data) throw new Error("Forbidden");
}

/** Amounts plus whether each one currently has a payment link configured. */
export const getTopupOptions = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data } = await context.supabase
      .from("app_settings")
      .select("value")
      .eq("key", "flutterwave_config")
      .maybeSingle();
    const links = ((data as any)?.value?.links ?? {}) as Record<string, string>;
    return {
      currency: TOPUP_CURRENCY,
      options: TOPUP_AMOUNTS.map((a) => ({ amount: a, available: Boolean(links[String(a)]) })),
    };
  });

/** Record the intent and hand back the pre-created payment link for that amount. */
export const startTopup = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ amount: z.number() }).parse(i))
  .handler(async ({ data, context }) => {
    if (!(TOPUP_AMOUNTS as readonly number[]).includes(data.amount)) throw new Error("Unsupported amount");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    const { data: cfg } = await supabaseAdmin
      .from("app_settings")
      .select("value")
      .eq("key", "flutterwave_config")
      .maybeSingle();
    const url = ((cfg as any)?.value?.links ?? {})[String(data.amount)];
    if (!url) throw new Error("This amount is not available yet. Please try another amount.");

    const { data: profile } = await supabaseAdmin
      .from("profiles")
      .select("email, first_name, last_name")
      .eq("id", context.userId)
      .maybeSingle();

    const funding_id = makeFundingId();
    const { error } = await supabaseAdmin.from("wallet_topups").insert({
      funding_id,
      user_id: context.userId,
      amount: data.amount,
      currency: TOPUP_CURRENCY,
      status: "pending",
      customer_email: (profile as any)?.email ?? null,
      customer_name: `${(profile as any)?.first_name ?? ""} ${(profile as any)?.last_name ?? ""}`.trim() || null,
    });
    if (error) throw new Error(error.message);

    return { funding_id, url };
  });

/** The signed-in user's own top-up attempts. */
export const myTopups = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data } = await context.supabase
      .from("wallet_topups")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(50);
    return data ?? [];
  });

/** Admin: every wallet deposit record, newest first. */
export const adminListTopups = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context.supabase, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: rows } = await supabaseAdmin
      .from("wallet_topups")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(1000);
    const ids = Array.from(new Set((rows ?? []).map((r: any) => r.user_id).filter(Boolean)));
    let profiles: any[] = [];
    if (ids.length) {
      const { data } = await supabaseAdmin
        .from("profiles")
        .select("id, first_name, last_name, email, user_code, country, phone, wallet_balance")
        .in("id", ids);
      profiles = data ?? [];
    }
    const map = new Map(profiles.map((p) => [p.id, p]));
    return (rows ?? []).map((r: any) => ({ ...r, profile: r.user_id ? map.get(r.user_id) ?? null : null }));
  });

/** Admin: release a flagged payment to the user's wallet after review. */
export const adminResolveTopup = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) =>
    z.object({
      id: z.string().uuid(),
      action: z.enum(["release", "reject"]),
      user_id: z.string().uuid().optional(),
    }).parse(i),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { creditTopup } = await import("@/lib/topups.server");

    if (data.action === "reject") {
      await supabaseAdmin
        .from("wallet_topups")
        .update({ status: "rejected", resolved_at: new Date().toISOString(), resolved_by: context.userId })
        .eq("id", data.id);
      return { ok: true };
    }

    if (data.user_id) {
      await supabaseAdmin.from("wallet_topups").update({ user_id: data.user_id }).eq("id", data.id);
    }
    const balance = await creditTopup(supabaseAdmin, data.id);
    await supabaseAdmin
      .from("wallet_topups")
      .update({ resolved_at: new Date().toISOString(), resolved_by: context.userId })
      .eq("id", data.id);
    return { ok: true, balance };
  });

/** Admin: order spend records for the order balance breakdown. */
export const adminOrderBalances = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context.supabase, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: allRows } = await supabaseAdmin
      .from("orders")
      .select("id, order_code, user_id, service_name, category, title, price, subtotal, discount_amount, tax_amount, coupon_code, status, created_at, expected_delivery, quantity, unit_price, pricing_model, delivery_days")
      .order("created_at", { ascending: false })
      .limit(1000);
    // Rejected and cancelled orders were refunded, so they are not part of the balance.
    const rows = (allRows ?? []).filter((r: any) => r.status !== "rejected" && r.status !== "cancelled");
    const ids = Array.from(new Set((rows ?? []).map((r: any) => r.user_id).filter(Boolean)));

    let profiles: any[] = [];
    if (ids.length) {
      const { data } = await supabaseAdmin
        .from("profiles")
        .select("id, first_name, last_name, email, user_code, country")
        .in("id", ids);
      profiles = data ?? [];
    }
    const map = new Map(profiles.map((p) => [p.id, p]));
    return (rows ?? []).map((r: any) => ({ ...r, profile: r.user_id ? map.get(r.user_id) ?? null : null }));
  });
