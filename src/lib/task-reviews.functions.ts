import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

async function assertAdmin(supabase: any, userId: string) {
  const { data } = await supabase.rpc("has_role", { _user_id: userId, _role: "admin" });
  if (!data) throw new Error("Forbidden");
}

export const submitTaskReview = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) =>
    z.object({ orderId: z.string().uuid(), body: z.string().trim().min(3).max(4000) }).parse(i),
  )
  .handler(async ({ data, context }) => {
    const { data: order } = await context.supabase
      .from("orders")
      .select("id, user_id, status")
      .eq("id", data.orderId)
      .maybeSingle();
    if (!order || (order as any).user_id !== context.userId) throw new Error("Not allowed");

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin.from("task_reviews" as any).insert({
      order_id: data.orderId,
      user_id: context.userId,
      body: data.body,
    } as any);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const adminListTaskReviews = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context.supabase, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: reviews } = await supabaseAdmin
      .from("task_reviews" as any)
      .select("id, order_id, user_id, body, created_at")
      .order("created_at", { ascending: false })
      .limit(300);
    const rows = (reviews ?? []) as any[];
    if (rows.length === 0) return [];

    const userIds = [...new Set(rows.map((r) => r.user_id))];
    const orderIds = [...new Set(rows.map((r) => r.order_id))];
    const [{ data: profiles }, { data: orders }] = await Promise.all([
      supabaseAdmin.from("profiles").select("id, first_name, last_name, email, user_code").in("id", userIds),
      supabaseAdmin.from("orders").select("id, order_code, service_name, title").in("id", orderIds),
    ]);
    const pMap = new Map((profiles ?? []).map((p: any) => [p.id, p]));
    const oMap = new Map((orders ?? []).map((o: any) => [o.id, o]));

    const groups = new Map<string, any>();
    for (const r of rows) {
      const p: any = pMap.get(r.user_id);
      const o: any = oMap.get(r.order_id);
      if (!groups.has(r.user_id)) {
        groups.set(r.user_id, {
          user_id: r.user_id,
          name: p ? `${p.first_name ?? ""} ${p.last_name ?? ""}`.trim() || "Customer" : "Customer",
          email: p?.email ?? null,
          user_code: p?.user_code ?? null,
          last_at: r.created_at,
          reviews: [] as any[],
        });
      }
      groups.get(r.user_id).reviews.push({
        id: r.id,
        body: r.body,
        created_at: r.created_at,
        order_id: r.order_id,
        order_code: o?.order_code ?? null,
        service_name: o?.title || o?.service_name || null,
      });
    }
    return [...groups.values()];
  });
