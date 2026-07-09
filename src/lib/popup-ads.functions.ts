import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const AdInput = z.object({
  title: z.string().max(200).optional().nullable(),
  body: z.string().min(1).max(4000),
  cta_label: z.string().max(80).optional().nullable(),
  cta_href: z.string().max(500).optional().nullable(),
  category: z.enum(["promo", "external", "review"]).default("promo"),
  position: z.enum(["center", "top", "bottom"]).default("center"),
  trigger_when: z.enum(["immediate", "after_5s", "on_order_page"]).default("immediate"),
  rating_prompt: z.boolean().default(false),
  active: z.boolean().default(true),
});

export const listMyActiveAds = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    const { data: ads } = await supabase.from("popup_ads").select("*").eq("active", true).order("created_at", { ascending: false });
    const { data: responses } = await supabase.from("popup_ad_responses").select("ad_id, dismissed").eq("user_id", userId);
    const dismissedIds = new Set((responses ?? []).filter((r: any) => r.dismissed).map((r: any) => r.ad_id));
    return (ads ?? []).filter((a: any) => !dismissedIds.has(a.id));
  });

export const respondToAd = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) =>
    z.object({
      ad_id: z.string().uuid(),
      dismissed: z.boolean().optional(),
      rating: z.number().int().min(1).max(5).optional().nullable(),
      recommend: z.string().max(80).optional().nullable(),
      feedback: z.string().max(2000).optional().nullable(),
    }).parse(i),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { error } = await supabase.from("popup_ad_responses").upsert({
      ad_id: data.ad_id,
      user_id: userId,
      dismissed: data.dismissed ?? true,
      rating: data.rating ?? null,
      recommend: data.recommend ?? null,
      feedback: data.feedback ?? null,
    } as any, { onConflict: "ad_id,user_id" });
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const adminListAds = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    const { data: isAdmin } = await supabase.rpc("has_role", { _user_id: userId, _role: "admin" });
    if (!isAdmin) throw new Error("Forbidden");
    const { data } = await supabase.from("popup_ads").select("*").order("created_at", { ascending: false });
    return data ?? [];
  });

export const adminCreateAd = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => AdInput.parse(i))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { data: isAdmin } = await supabase.rpc("has_role", { _user_id: userId, _role: "admin" });
    if (!isAdmin) throw new Error("Forbidden");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error, data: row } = await supabaseAdmin.from("popup_ads").insert(data as any).select("*").maybeSingle();
    if (error) throw new Error(error.message);
    return row;
  });

export const adminToggleAd = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ id: z.string().uuid(), active: z.boolean() }).parse(i))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { data: isAdmin } = await supabase.rpc("has_role", { _user_id: userId, _role: "admin" });
    if (!isAdmin) throw new Error("Forbidden");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin.from("popup_ads").update({ active: data.active } as any).eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const adminDeleteAd = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ id: z.string().uuid() }).parse(i))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { data: isAdmin } = await supabase.rpc("has_role", { _user_id: userId, _role: "admin" });
    if (!isAdmin) throw new Error("Forbidden");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin.from("popup_ads").delete().eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });
