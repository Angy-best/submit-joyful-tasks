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
  trigger_when: z.enum(["immediate", "after_5s", "after_10s", "after_5min", "on_order_page"]).default("immediate"),
  rating_prompt: z.boolean().default(false),
  active: z.boolean().default(true),
  audience: z.enum(["all", "ordered", "non_ordered"]).default("all"),
  link_service_id: z.string().uuid().nullable().optional(),
  media_path: z.string().max(500).nullable().optional(),
  media_type: z.enum(["image", "video"]).nullable().optional(),
  survey_config: z
    .object({
      recommend_question: z.string().max(300).optional(),
      satisfaction_question: z.string().max(300).optional(),
    })
    .nullable()
    .optional(),
});

export const signPopupMedia = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ path: z.string().min(1) }).parse(i))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: signed, error } = await supabaseAdmin.storage.from("popup-ads").createSignedUrl(data.path, 3600);
    if (error || !signed) throw new Error(error?.message ?? "Could not sign");
    void context;
    return { url: signed.signedUrl };
  });

export const listMyActiveAds = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    const { data: ads } = await supabase.from("popup_ads").select("*").eq("active", true).order("created_at", { ascending: false });
    const { data: responses } = await supabase.from("popup_ad_responses").select("ad_id, dismissed").eq("user_id", userId);
    const dismissedIds = new Set((responses ?? []).filter((r: any) => r.dismissed).map((r: any) => r.ad_id));

    // Audience filter: check if user has any orders
    const { count } = await (supabase as any).from("orders").select("id", { count: "exact", head: true }).eq("user_id", userId);
    const hasOrdered = (count ?? 0) > 0;

    return (ads ?? []).filter((a: any) => {
      if (dismissedIds.has(a.id)) return false;
      const aud = a.audience ?? "all";
      if (aud === "ordered" && !hasOrdered) return false;
      if (aud === "non_ordered" && hasOrdered) return false;
      return true;
    });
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
      responses: z.record(z.string(), z.any()).optional().nullable(),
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
      responses: data.responses ?? null,
    } as any, { onConflict: "ad_id,user_id" });
    if (error) throw new Error(error.message);

    // If this is a survey response with meaningful content, forward to support tickets
    const hasContent = data.rating != null || data.recommend || data.feedback || data.responses;
    if (hasContent) {
      const { data: ad } = await supabase.from("popup_ads").select("category, title").eq("id", data.ad_id).maybeSingle();
      if ((ad as any)?.category === "review") {
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const parts: string[] = [];
        if (data.rating != null) parts.push(`Stars: ${data.rating}/5`);
        if (data.recommend) parts.push(`Recommend: ${data.recommend}`);
        const r = data.responses as any;
        if (r?.satisfaction) parts.push(`Satisfaction: ${r.satisfaction}`);
        if (data.feedback) parts.push(`\nFeedback:\n${data.feedback}`);
        await supabaseAdmin.from("support_tickets" as any).insert({
          user_id: userId,
          subject: `Feedback: ${(ad as any)?.title ?? "Survey response"}`,
          body: parts.join("\n") || "(no feedback)",
          status: "open",
        });
      }
    }
    return { ok: true };
  });

export const adminListAds = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    const { data: isAdmin } = await supabase.rpc("has_role", { _user_id: userId, _role: "admin" });
    if (!isAdmin) return [] as any[];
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
