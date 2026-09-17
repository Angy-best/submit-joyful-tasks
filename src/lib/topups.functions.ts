import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { TOPUP_AMOUNTS, TOPUP_CURRENCY, makeFundingId } from "@/lib/topups";

async function assertAdmin(supabase: any, userId: string) {
  const { data } = await supabase.rpc("has_role", { _user_id: userId, _role: "admin" });
  if (!data) throw new Error("Forbidden");
}

/** Fixed amounts plus the publishable Flutterwave key used by the inline checkout. */
export const getTopupOptions = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async () => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { getFlutterwaveKeys } = await import("@/lib/flutterwave.server");
    const { publicKey, testMode } = await getFlutterwaveKeys(supabaseAdmin);
    const { data: limitsRow } = await supabaseAdmin
      .from("app_settings")
      .select("value")
      .eq("key", "wallet_limits")
      .maybeSingle();
    const limits = (limitsRow as any)?.value ?? { min: 5, max: 7000 };
    const min = Math.max(0, Number(limits.min) || 0);
    const max = Math.max(min, Number(limits.max) || min);
    return {
      currency: TOPUP_CURRENCY,
      publicKey,
      testMode,
      configured: Boolean(publicKey),
      min,
      max,
      options: TOPUP_AMOUNTS.map((a) => ({ amount: a, available: Boolean(publicKey) && a >= min && a <= max })),
    };
  });

/** Record the intent and hand back everything the inline checkout needs. */
export const startTopup = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ amount: z.number() }).parse(i))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { getFlutterwaveKeys } = await import("@/lib/flutterwave.server");
    const { publicKey, testMode } = await getFlutterwaveKeys(supabaseAdmin);
    if (!publicKey) throw new Error("Payments are not configured yet. Please contact support.");

    const { data: limitsRow } = await supabaseAdmin
      .from("app_settings")
      .select("value")
      .eq("key", "wallet_limits")
      .maybeSingle();
    const limits = (limitsRow as any)?.value ?? { min: 5, max: 7000 };
    const min = Math.max(0, Number(limits.min) || 0);
    const max = Math.max(min, Number(limits.max) || min);
    if (!Number.isFinite(data.amount) || data.amount < min || data.amount > max) {
      throw new Error(`Enter an amount between $${min.toLocaleString()} and $${max.toLocaleString()}`);
    }



    const { data: profile } = await supabaseAdmin
      .from("profiles")
      .select("email, first_name, last_name, user_code")
      .eq("id", context.userId)
      .maybeSingle();

    const funding_id = makeFundingId();
    const name = `${(profile as any)?.first_name ?? ""} ${(profile as any)?.last_name ?? ""}`.trim() || null;
    const { error } = await supabaseAdmin.from("wallet_topups").insert({
      funding_id,
      user_id: context.userId,
      amount: data.amount,
      currency: TOPUP_CURRENCY,
      status: "pending",
      provider: "flutterwave",
      provider_ref: funding_id,
      customer_email: (profile as any)?.email ?? null,
      customer_name: name,
    });
    if (error) throw new Error(error.message);

    // Exactly the details Flutterwave should receive, nothing more.
    return {
      funding_id,
      publicKey,
      testMode,
      amount: data.amount,
      currency: TOPUP_CURRENCY,
      customer: {
        email: (profile as any)?.email ?? "",
        name: name ?? "",
      },
      meta: {
        full_name: name ?? "",
        email: (profile as any)?.email ?? "",
        amount: data.amount,
        currency: TOPUP_CURRENCY,
        funding_id,
        purpose: "Wallet Funding for creative, digital and professional services.",
        user_id: context.userId,
        wallet_id: (profile as any)?.user_code ?? "",
        timestamp: new Date().toISOString(),
      },
    };
  });

/**
 * Verify a finished inline payment server-side with the Flutterwave secret key
 * and credit the wallet only when status, amount and currency all match.
 */
export const verifyTopup = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ funding_id: z.string().min(3) }).parse(i))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { verifyByReference, settleTopup, getFlutterwaveKeys } = await import("@/lib/flutterwave.server");
    const { secretKey: secret } = await getFlutterwaveKeys(supabaseAdmin);
    if (!secret) throw new Error("Payments are not configured yet. Please contact support.");


    const { data: topup } = await supabaseAdmin
      .from("wallet_topups")
      .select("*")
      .eq("funding_id", data.funding_id)
      .maybeSingle();
    if (!topup) throw new Error("Top-up not found");
    if ((topup as any).user_id !== context.userId) throw new Error("Forbidden");
    if ((topup as any).status === "credited") return { status: "credited" as const };

    const payment = await verifyByReference(secret, data.funding_id);
    return await settleTopup(supabaseAdmin, topup, payment);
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

/** Admin: successful wallet deposit records, newest first. */
export const adminListTopups = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context.supabase, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: rows } = await supabaseAdmin
      .from("wallet_topups")
      .select("*")
      .eq("status", "credited")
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

/** Admin: every amount that makes up the Refund Total, grouped once per order. */
export const adminRefundBreakdown = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context.supabase, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    const [{ data: txs }, { data: refundedOrders }] = await Promise.all([
      supabaseAdmin
        .from("wallet_transactions")
        .select("id, amount, description, user_id, order_id, balance_after, created_at")
        .eq("type", "refund")
        .order("created_at", { ascending: false })
        .limit(5000),
      supabaseAdmin
        .from("orders")
        .select("id, order_code, user_id, service_name, category, title, price, status, created_at, expected_delivery, rejected_at")
        .in("status", ["rejected", "cancelled"])
        .order("created_at", { ascending: false })
        .limit(5000),
    ]);

    // Money clawed back with a revoked wallet credit code never left the platform,
    // so those rows are not refunds.
    const refunds = (txs ?? []).filter(
      (t: any) => !String(t?.description ?? "").toLowerCase().includes("wallet credit code"),
    );
    const orderIds = Array.from(new Set(refunds.map((t: any) => t.order_id).filter(Boolean)));
    let refundOrders: any[] = [];
    if (orderIds.length) {
      const { data } = await supabaseAdmin
        .from("orders")
        .select("id, order_code, user_id, service_name, category, title, price, status, created_at, expected_delivery, rejected_at")
        .in("id", orderIds);
      refundOrders = data ?? [];
    }
    const orderMap = new Map([...(refundOrders ?? []), ...(refundedOrders ?? [])].map((o: any) => [o.id, o]));

    const byOrder = new Map<string, any>();
    const noOrder: any[] = [];
    for (const t of refunds as any[]) {
      if (!t.order_id) {
        noOrder.push(t);
        continue;
      }
      const existing = byOrder.get(t.order_id);
      const amount = Number(t.amount || 0);
      // One refunded order contributes once, at its largest recorded refund amount.
      if (!existing || amount > Number(existing.amount || 0)) {
        byOrder.set(t.order_id, { ...t, order: orderMap.get(t.order_id) ?? null });
      } else if (existing && !existing.order) {
        existing.order = orderMap.get(t.order_id) ?? null;
      }
    }

    // Rejected and cancelled orders are always refunded to the user. Include them even
    // when the matching wallet transaction is missing so this breakdown matches the total.
    for (const o of (refundedOrders ?? []) as any[]) {
      if (!byOrder.has(o.id)) {
        byOrder.set(o.id, {
          id: `order-${o.id}`,
          amount: Number(o.price || 0),
          description: `Order ${o.status}: ${o.order_code}`,
          user_id: o.user_id,
          order_id: o.id,
          balance_after: null,
          created_at: o.rejected_at ?? o.created_at,
          order: o,
        });
      }
    }

    const allRows = [...Array.from(byOrder.values()), ...noOrder.map((t: any) => ({ ...t, order: null }))]
      .sort((a: any, b: any) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());

    const userIds = Array.from(new Set(allRows.map((r: any) => r.user_id ?? r.order?.user_id).filter(Boolean)));
    let profiles: any[] = [];
    if (userIds.length) {
      const { data } = await supabaseAdmin
        .from("profiles")
        .select("id, first_name, last_name, email, user_code, country, phone")
        .in("id", userIds);
      profiles = data ?? [];
    }
    const profileMap = new Map(profiles.map((p) => [p.id, p]));
    const rows = allRows.map((r: any) => ({
      ...r,
      profile: profileMap.get(r.user_id ?? r.order?.user_id) ?? null,
      user_id: r.user_id ?? r.order?.user_id ?? null,
    }));
    const total = rows.reduce((s: number, r: any) => s + Number(r.amount || 0), 0);
    return { total, rows };
  });
