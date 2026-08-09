import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

async function assertAdmin(supabase: any, userId: string) {
  const { data } = await supabase.rpc("has_role", { _user_id: userId, _role: "admin" });
  if (!data) throw new Error("Forbidden");
}

const CouponInput = z.object({
  code: z.string().trim().min(2).max(60),
  discount_type: z.enum(["percent", "fixed"]),
  discount_value: z.number().positive(),
  starts_at: z.string().nullable().optional(),
  expires_at: z.string().nullable().optional(),
  max_uses_per_user: z.number().int().min(1).max(100).default(1),
  min_order_amount: z.number().nonnegative().default(0),
  audience: z.enum(["all", "new_users", "ordered", "non_ordered", "specific_users"]).default("all"),
  user_ids: z.array(z.string().uuid()).default([]),
  applies_to_all_services: z.boolean().default(true),
  service_ids: z.array(z.string().uuid()).default([]),
  active: z.boolean().default(true),
});

export const adminListCoupons = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context.supabase, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: coupons } = await supabaseAdmin
      .from("coupon_codes" as any)
      .select("*")
      .order("created_at", { ascending: false });
    const { data: reds } = await supabaseAdmin
      .from("coupon_redemptions" as any)
      .select("coupon_id, user_id, amount_discount, redeemed_at");
    const uses: Record<string, number> = {};
    for (const r of (reds ?? []) as any[]) uses[r.coupon_id] = (uses[r.coupon_id] ?? 0) + 1;
    return { coupons: coupons ?? [], usage: uses };
  });

export const adminCreateCoupon = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => CouponInput.parse(i))
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const allServices = data.applies_to_all_services || data.service_ids.length === 0;
    const { error } = await supabaseAdmin.from("coupon_codes" as any).insert({
      ...data,
      starts_at: data.starts_at ? new Date(data.starts_at).toISOString() : null,
      expires_at: data.expires_at ? new Date(data.expires_at).toISOString() : null,
      applies_to_all_services: allServices,
      service_ids: allServices ? [] : data.service_ids,
      code: data.code.toUpperCase(),
      created_by: context.userId,
    } as any);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const adminUpdateCoupon = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) =>
    z.object({ id: z.string().uuid(), patch: CouponInput.partial() }).parse(i),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const patch: any = { ...data.patch };
    if (patch.code) patch.code = String(patch.code).toUpperCase();
    if (patch.starts_at) patch.starts_at = new Date(patch.starts_at).toISOString();
    if (patch.expires_at) patch.expires_at = new Date(patch.expires_at).toISOString();
    if (patch.applies_to_all_services === true || (Array.isArray(patch.service_ids) && patch.service_ids.length === 0)) {
      patch.applies_to_all_services = true;
      patch.service_ids = [];
    }
    const { error } = await supabaseAdmin.from("coupon_codes" as any).update(patch).eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const adminDeleteCoupon = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ id: z.string().uuid() }).parse(i))
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin.from("coupon_codes" as any).delete().eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

// Public/server-side helper: validate + compute discount for a service+amount+user.
export async function evaluateCoupon(
  supabaseAdmin: any,
  args: { code: string; userId: string; serviceId: string; subtotal: number },
): Promise<{ coupon: any; discount: number; hasOrdered: boolean; usedCount: number }> {
  const { data: c } = await supabaseAdmin
    .from("coupon_codes")
    .select("*")
    .ilike("code", args.code.trim())
    .maybeSingle();
  if (!c) throw new Error("Invalid coupon code");
  if (!c.active) throw new Error("This coupon is not active");
  const now = Date.now();
  if (c.starts_at && new Date(c.starts_at).getTime() > now) throw new Error(`Coupon starts ${new Date(c.starts_at).toLocaleString()}`);
  if (c.expires_at && new Date(c.expires_at).getTime() < now) throw new Error("Coupon expired");
  if (Number(args.subtotal) < Number(c.min_order_amount || 0)) {
    throw new Error(`Minimum order amount for this code is $${Number(c.min_order_amount).toFixed(2)}`);
  }
  const selectedServices = Array.isArray(c.service_ids) ? c.service_ids : [];
  const appliesToAllServices = c.applies_to_all_services !== false || selectedServices.length === 0;
  if (!appliesToAllServices && !selectedServices.includes(args.serviceId)) {
    throw new Error("Coupon not valid on this service");
  }

  // Audience checks
  const { data: ordersByUser } = await supabaseAdmin
    .from("orders")
    .select("id", { count: "exact", head: true })
    .eq("user_id", args.userId);
  const orderCount = (ordersByUser as any)?.length ?? 0; // head=true → data null; use count below
  const { count: userOrders } = await supabaseAdmin
    .from("orders")
    .select("id", { count: "exact", head: true })
    .eq("user_id", args.userId);
  const hasOrdered = (userOrders ?? orderCount ?? 0) > 0;
  if (c.audience === "new_users" && hasOrdered) throw new Error("Coupon is for new users only");
  if (c.audience === "ordered" && !hasOrdered) throw new Error("Coupon is for existing customers only");
  if (c.audience === "non_ordered" && hasOrdered) throw new Error("Coupon is for customers who have never ordered");
  if (c.audience === "specific_users" && !(c.user_ids ?? []).includes(args.userId)) {
    throw new Error("Coupon is not available for your account");
  }

  // Per-user usage limit
  const { count: usedCount } = await supabaseAdmin
    .from("coupon_redemptions")
    .select("id", { count: "exact", head: true })
    .eq("coupon_id", c.id)
    .eq("user_id", args.userId);
  if ((usedCount ?? 0) >= Number(c.max_uses_per_user || 1)) {
    throw new Error("You have already used this coupon the maximum number of times");
  }

  const val = Number(c.discount_value || 0);
  let discount = c.discount_type === "percent" ? (args.subtotal * val) / 100 : val;
  discount = Math.min(discount, args.subtotal);
  discount = Math.round(discount * 100) / 100;
  return { coupon: c, discount, hasOrdered, usedCount: usedCount ?? 0 };
}

export const previewCoupon = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) =>
    z
      .object({
        code: z.string().min(1).max(60),
        serviceId: z.string().uuid(),
        subtotal: z.number().nonnegative(),
      })
      .parse(i),
  )
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    try {
      const { coupon, discount, hasOrdered, usedCount } = await evaluateCoupon(supabaseAdmin, {
        code: data.code,
        userId: context.userId,
        serviceId: data.serviceId,
        subtotal: data.subtotal,
      });
      return {
        ok: true as const,
        error: null as string | null,
        id: coupon.id,
        code: coupon.code,
        discount_type: coupon.discount_type,
        discount_value: Number(coupon.discount_value),
        min_order_amount: Number(coupon.min_order_amount || 0),
        max_uses_per_user: Number(coupon.max_uses_per_user || 1),
        audience: coupon.audience,
        applies_to_all_services: !!coupon.applies_to_all_services,
        service_ids: coupon.service_ids ?? [],
        starts_at: coupon.starts_at,
        expires_at: coupon.expires_at,
        active: !!coupon.active,
        used_count: usedCount,
        has_ordered: hasOrdered,
        discount,
      };
    } catch (e: any) {
      // Returned instead of thrown so the shopper sees the exact reason.
      return { ok: false as const, error: String(e?.message ?? "Invalid coupon code") };
    }
  });
