import { createServerFn } from "@tanstack/react-start";
import { getRequestHeader } from "@tanstack/react-start/server";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

function parseUA(ua: string) {
  const s = (ua || "").toLowerCase();
  let device_type: "mobile" | "tablet" | "desktop" = "desktop";
  if (/tablet|ipad/.test(s)) device_type = "tablet";
  else if (/mobile|iphone|android(?!.*tablet)/.test(s)) device_type = "mobile";

  let browser = "Unknown";
  if (/edg\//.test(s)) browser = "Edge";
  else if (/chrome\//.test(s) && !/edg\//.test(s)) browser = "Chrome";
  else if (/firefox\//.test(s)) browser = "Firefox";
  else if (/safari\//.test(s) && !/chrome\//.test(s)) browser = "Safari";
  else if (/opr\/|opera/.test(s)) browser = "Opera";

  let device_name = "Unknown device";
  if (/iphone/.test(s)) device_name = "iPhone";
  else if (/ipad/.test(s)) device_name = "iPad";
  else if (/android/.test(s)) device_name = "Android";
  else if (/windows/.test(s)) device_name = "Windows PC";
  else if (/mac os|macintosh/.test(s)) device_name = "Mac";
  else if (/linux/.test(s)) device_name = "Linux";
  return { device_type, browser, device_name };
}

async function lookupIp(ip: string | null) {
  if (!ip || ip === "127.0.0.1" || ip.startsWith("::")) return { country: null, city: null, isp: null };
  try {
    const res = await fetch(`https://ipapi.co/${ip}/json/`, { headers: { "user-agent": "submit-tasks" } });
    if (!res.ok) return { country: null, city: null, isp: null };
    const j: any = await res.json();
    return { country: j.country_name ?? null, city: j.city ?? null, isp: j.org ?? null };
  } catch { return { country: null, city: null, isp: null }; }
}

export const logSession = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ session_id: z.string().uuid().optional().nullable() }).parse(i))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const ua = getRequestHeader("user-agent") ?? "";
    const xff = getRequestHeader("x-forwarded-for") ?? getRequestHeader("cf-connecting-ip") ?? "";
    const ip = xff.split(",")[0].trim() || null;
    const { device_type, browser, device_name } = parseUA(ua);
    const { data: isAdmin } = await supabase.rpc("has_role", { _user_id: userId, _role: "admin" });

    if (data.session_id) {
      await (supabase as any).from("user_sessions").update({ last_seen: new Date().toISOString() }).eq("id", data.session_id).eq("user_id", userId);
      return { session_id: data.session_id };
    }
    const geo = await lookupIp(ip);
    const { data: row } = await (supabase as any).from("user_sessions").insert({
      user_id: userId, is_admin: !!isAdmin,
      ip, user_agent: ua, device_name, device_type, browser,
      country: geo.country, city: geo.city, isp: geo.isp,
    }).select("id").maybeSingle();
    return { session_id: row?.id as string | undefined };
  });

async function assertAdmin(supabase: any, userId: string) {
  const { data } = await supabase.rpc("has_role", { _user_id: userId, _role: "admin" });
  if (!data) throw new Error("Forbidden");
}

export const adminListSecurityUsers = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ kind: z.enum(["user", "admin"]) }).parse(i))
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: roles } = await supabaseAdmin.from("user_roles").select("user_id, role");
    const adminIds = new Set((roles ?? []).filter((r: any) => r.role === "admin").map((r: any) => r.user_id));
    const { data: profiles } = await supabaseAdmin
      .from("profiles")
      .select("id, first_name, last_name, email, user_code, status, created_at")
      .order("created_at", { ascending: true });
    const filtered = (profiles ?? []).filter((p: any) =>
      data.kind === "admin" ? adminIds.has(p.id) : !adminIds.has(p.id),
    );
    // Attach last_seen from sessions
    const ids = filtered.map((p: any) => p.id);
    let lastSeenMap: Record<string, string> = {};
    if (ids.length) {
      const { data: sessions } = await supabaseAdmin
        .from("user_sessions" as any)
        .select("user_id, last_seen")
        .in("user_id", ids as any);
      for (const s of (sessions ?? []) as any[]) {
        if (!lastSeenMap[s.user_id] || s.last_seen > lastSeenMap[s.user_id]) lastSeenMap[s.user_id] = s.last_seen;
      }
    }
    // First admin (oldest) is protected owner
    let ownerId: string | null = null;
    if (data.kind === "admin" && filtered.length) ownerId = filtered[0].id;
    return { rows: filtered.map((p: any) => ({ ...p, last_seen: lastSeenMap[p.id] ?? null })), owner_id: ownerId };
  });

export const adminGetUserSecurityDetail = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ user_id: z.string().uuid() }).parse(i))
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: profile } = await supabaseAdmin.from("profiles").select("*").eq("id", data.user_id).maybeSingle();
    const { data: sessions } = await supabaseAdmin
      .from("user_sessions" as any)
      .select("*")
      .eq("user_id", data.user_id)
      .order("last_seen", { ascending: false });
    const { data: activity } = await supabaseAdmin
      .from("admin_activity_log" as any)
      .select("*")
      .eq("admin_user_id", data.user_id)
      .order("created_at", { ascending: false })
      .limit(200);
    return { profile, sessions: sessions ?? [], activity: activity ?? [] };
  });

export const adminTerminateSession = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ session_id: z.string().uuid(), target_user_id: z.string().uuid() }).parse(i))
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    // Protect the first admin (owner / AJ101) and self.
    if (data.target_user_id === context.userId) throw new Error("Cannot terminate your own session.");
    const { data: roles } = await supabaseAdmin.from("user_roles").select("user_id, role").eq("role", "admin" as any);
    if (roles && roles.length) {
      const { data: profs } = await supabaseAdmin
        .from("profiles")
        .select("id, created_at")
        .in("id", roles.map((r: any) => r.user_id) as any)
        .order("created_at", { ascending: true })
        .limit(1);
      if (profs && profs[0] && (profs[0] as any).id === data.target_user_id) {
        throw new Error("The primary admin (AJ101) cannot be terminated.");
      }
    }
    await supabaseAdmin.auth.admin.signOut(data.target_user_id, "global" as any).catch(() => {});
    await supabaseAdmin
      .from("user_sessions" as any)
      .update({ terminated_at: new Date().toISOString() })
      .eq("id", data.session_id);
    await supabaseAdmin.from("admin_activity_log" as any).insert({
      admin_user_id: context.userId,
      action: "terminate_session",
      target_type: "user",
      target_id: data.target_user_id,
      details: { session_id: data.session_id },
    });
    return { ok: true };
  });

export const adminSuspendUser = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ user_id: z.string().uuid(), suspend: z.boolean() }).parse(i))
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    await supabaseAdmin.from("profiles").update({ status: data.suspend ? "suspended" : "active" } as any).eq("id", data.user_id);
    if (data.suspend) await supabaseAdmin.auth.admin.signOut(data.user_id, "global" as any).catch(() => {});
    await supabaseAdmin.from("admin_activity_log" as any).insert({
      admin_user_id: context.userId,
      action: data.suspend ? "suspend_user" : "unsuspend_user",
      target_type: "user",
      target_id: data.user_id,
    });
    return { ok: true };
  });

export const listServicesForAd = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data } = await (context.supabase as any).from("services").select("id, slug, name").order("name");
    return data ?? [];
  });
