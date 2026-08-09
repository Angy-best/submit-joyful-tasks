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
      const { data: existing } = await (supabase as any)
        .from("user_sessions")
        .select("id, terminated_at")
        .eq("id", data.session_id)
        .eq("user_id", userId)
        .maybeSingle();
      if (existing?.terminated_at) return { session_id: data.session_id, terminated: true };
      await (supabase as any).from("user_sessions").update({ last_seen: new Date().toISOString() }).eq("id", data.session_id).eq("user_id", userId);
      return { session_id: data.session_id, terminated: false };
    }
    const geo = await lookupIp(ip);
    const { data: row } = await (supabase as any).from("user_sessions").insert({
      user_id: userId, is_admin: !!isAdmin,
      ip, user_agent: ua, device_name, device_type, browser,
      country: geo.country, city: geo.city, isp: geo.isp,
    }).select("id").maybeSingle();
    return { session_id: row?.id as string | undefined };
  });

async function isAdmin(supabase: any, userId: string) {
  const { data } = await supabase.rpc("has_role", { _user_id: userId, _role: "admin" });
  return !!data;
}
async function assertAdmin(supabase: any, userId: string) {
  if (!(await isAdmin(supabase, userId))) throw new Error("Forbidden");
}

export const adminListSecurityUsers = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ kind: z.enum(["user", "admin"]) }).parse(i))
  .handler(async ({ data, context }) => {
    if (!(await isAdmin(context.supabase, context.userId))) return { rows: [], owner_id: null, denied: true };
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    const { data: authList } = await supabaseAdmin.auth.admin.listUsers({ perPage: 1000 });
    const authUsers = (authList?.users ?? []) as any[];
    const authMap = new Map<string, any>(authUsers.map((u) => [u.id, u]));

    const { data: roles } = await supabaseAdmin.from("user_roles").select("user_id, role");
    const adminIds = new Set((roles ?? []).filter((r: any) => r.role === "admin").map((r: any) => r.user_id));

    const { data: profiles } = await supabaseAdmin
      .from("profiles")
      .select("id, first_name, last_name, email, user_code, status, country, phone, wallet_balance, created_at")
      .order("created_at", { ascending: true })
      .limit(1000);
    const profileMap = new Map<string, any>((profiles ?? []).map((p: any) => [p.id, p]));

    const { data: adminCredentials } = await supabaseAdmin
      .from("admin_credentials")
      .select("id, username, created_by, created_at")
      .order("created_at", { ascending: true });

    const primaryAdminProfile = (profiles ?? [])
      .filter((p: any) => adminIds.has(p.id))
      .sort((a: any, b: any) => String(a.created_at).localeCompare(String(b.created_at)))[0] ?? null;
    const primaryCredential = (adminCredentials ?? []).find((c: any) => c.username === "AJ101") ?? (adminCredentials ?? [])[0] ?? null;
    const primaryAdminUserId = primaryAdminProfile?.id ?? context.userId;

    const adminCredentialByUserId = new Map<string, any>();
    if (primaryCredential && primaryAdminUserId) adminCredentialByUserId.set(primaryAdminUserId, primaryCredential);
    for (const credential of (adminCredentials ?? []) as any[]) {
      if (credential.created_by && !adminCredentialByUserId.has(credential.created_by)) {
        adminCredentialByUserId.set(credential.created_by, credential);
      }
    }

    const baseUsers: any[] = [...(profiles ?? [])];
    for (const u of authUsers) {
      if (!profileMap.has(u.id)) {
        const meta = u.user_metadata ?? {};
        baseUsers.push({
          id: u.id,
          email: u.email ?? null,
          first_name: meta.first_name ?? (u.email ? String(u.email).split("@")[0] : "User"),
          last_name: meta.last_name ?? "",
          user_code: "—",
          status: "active",
          country: null,
          phone: null,
          wallet_balance: null,
          created_at: u.created_at,
        });
      }
    }

    const userRows = baseUsers.map((p: any) => {
      const u = authMap.get(p.id) ?? {};
      const meta = u.user_metadata ?? {};
      const credential = adminCredentialByUserId.get(p.id);
      return {
        id: p.id,
        user_id: p.id,
        credential_id: credential?.id ?? null,
        kind: "user" as const,
        email: p.email ?? u.email ?? null,
        first_name: p.first_name ?? meta.first_name ?? (u.email ? String(u.email).split("@")[0] : ""),
        last_name: p.last_name ?? meta.last_name ?? "",
        user_code: p.user_code ?? "—",
        admin_username: credential?.username ?? null,
        is_admin: adminIds.has(p.id),
        is_protected: credential?.username === "AJ101",
        status: p.status ?? "active",
        country: p.country ?? null,
        phone: p.phone ?? null,
        wallet_balance: p.wallet_balance ?? null,
        created_at: p.created_at ?? u.created_at,
      };
    });

    const adminRows = (adminCredentials ?? []).map((credential: any, index: number) => {
      const linkedUserId = credential.username === "AJ101" ? primaryAdminUserId : credential.created_by;
      const p = linkedUserId ? profileMap.get(linkedUserId) : null;
      const u = linkedUserId ? authMap.get(linkedUserId) : null;
      return {
        id: linkedUserId ?? credential.id,
        user_id: linkedUserId ?? null,
        credential_id: credential.id,
        kind: "admin" as const,
        email: p?.email ?? u?.email ?? null,
        first_name: credential.username,
        last_name: p ? `${p.first_name ?? ""} ${p.last_name ?? ""}`.trim() : "",
        user_code: credential.username,
        admin_username: credential.username,
        is_admin: true,
        is_protected: credential.username === "AJ101" || index === 0,
        status: p?.status ?? "active",
        country: p?.country ?? null,
        phone: p?.phone ?? null,
        wallet_balance: p?.wallet_balance ?? null,
        created_at: credential.created_at,
      };
    });

    const filtered = (data.kind === "admin" ? adminRows : userRows)
      .sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)));

    const ids = filtered.map((p) => p.user_id).filter(Boolean);
    const lastSeenMap: Record<string, string> = {};
    if (ids.length) {
      const { data: sessions } = await supabaseAdmin
        .from("user_sessions" as any)
        .select("user_id, last_seen")
        .in("user_id", ids as any);
      for (const s of (sessions ?? []) as any[]) {
        if (!lastSeenMap[s.user_id] || s.last_seen > lastSeenMap[s.user_id]) lastSeenMap[s.user_id] = s.last_seen;
      }
    }
    return {
      rows: filtered.map((p) => ({ ...p, last_seen: p.user_id ? lastSeenMap[p.user_id] ?? null : null })),
      owner_id: primaryAdminUserId ?? null,
      denied: false,
    };
  });

export const adminGetUserSecurityDetail = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({
    user_id: z.string().uuid().nullable().optional(),
    credential_id: z.string().uuid().nullable().optional(),
  }).parse(i))
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: credential } = data.credential_id
      ? await supabaseAdmin.from("admin_credentials").select("id, username, created_by, created_at").eq("id", data.credential_id).maybeSingle()
      : { data: null as any };
    const userId = data.user_id ?? (credential?.username === "AJ101" ? context.userId : credential?.created_by ?? null);
    const { data: profile } = userId
      ? await supabaseAdmin.from("profiles").select("*").eq("id", userId).maybeSingle()
      : { data: null as any };
    let authUser: any = null;
    if (userId) {
      const authRes = await supabaseAdmin.auth.admin.getUserById(userId).catch(() => null);
      authUser = authRes?.data?.user ?? null;
    }
    const { data: sessions } = userId
      ? await supabaseAdmin
        .from("user_sessions" as any)
        .select("*")
        .eq("user_id", userId)
        .order("last_seen", { ascending: false })
      : { data: [] as any[] };
    const { data: activity } = userId
      ? await supabaseAdmin
        .from("admin_activity_log" as any)
        .select("*")
        .eq("admin_user_id", userId)
        .order("created_at", { ascending: false })
        .limit(200)
      : { data: [] as any[] };
    return { profile, auth_user: authUser, credential, sessions: sessions ?? [], activity: activity ?? [] };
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

export const adminTerminateAllSessions = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ target_user_id: z.string().uuid() }).parse(i))
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    if (data.target_user_id === context.userId) throw new Error("Cannot terminate your own sessions.");
    const { data: roles } = await supabaseAdmin.from("user_roles").select("user_id").eq("role", "admin" as any);
    if (roles && roles.length) {
      const { data: profs } = await supabaseAdmin
        .from("profiles").select("id, created_at")
        .in("id", roles.map((r: any) => r.user_id) as any)
        .order("created_at", { ascending: true }).limit(1);
      if (profs && profs[0] && (profs[0] as any).id === data.target_user_id) {
        throw new Error("The primary admin (AJ101) cannot be terminated.");
      }
    }
    await supabaseAdmin.auth.admin.signOut(data.target_user_id, "global" as any).catch(() => {});
    await supabaseAdmin
      .from("user_sessions" as any)
      .update({ terminated_at: new Date().toISOString() })
      .eq("user_id", data.target_user_id)
      .is("terminated_at", null);
    await supabaseAdmin.from("admin_activity_log" as any).insert({
      admin_user_id: context.userId,
      action: "terminate_all_sessions",
      target_type: "user",
      target_id: data.target_user_id,
    });
    return { ok: true };
  });

export const adminSuspendUser = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ user_id: z.string().uuid(), suspend: z.boolean() }).parse(i))
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: aj101 } = await supabaseAdmin.from("admin_credentials").select("id").eq("username", "AJ101").maybeSingle();
    if (aj101) {
      const { data: adminRoles } = await supabaseAdmin.from("user_roles").select("user_id").eq("role", "admin" as any);
      const ids = (adminRoles ?? []).map((r: any) => r.user_id);
      if (ids.length) {
        const { data: firstAdmin } = await supabaseAdmin
          .from("profiles")
          .select("id, created_at")
          .in("id", ids as any)
          .order("created_at", { ascending: true })
          .limit(1);
        if ((firstAdmin ?? [])[0]?.id === data.user_id) throw new Error("The primary admin (AJ101) cannot be suspended.");
      }
    }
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

export const adminListSecurityAlerts = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context.supabase, context.userId);
    const { data, error } = await (context.supabase as any)
      .from("security_alerts")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(200);
    if (error) throw new Error(error.message);
    return data ?? [];
  });

export const adminResolveSecurityAlert = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ alert_id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId);
    const { error } = await (context.supabase as any)
      .from("security_alerts")
      .update({ resolved_at: new Date().toISOString(), resolved_by: context.userId })
      .eq("id", data.alert_id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const adminBlockSecurityAlertIp = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ alert_id: z.string().uuid(), ip: z.string().min(3).max(100) }).parse(input))
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId);
    const { error } = await (context.supabase as any).from("blocked_ips").upsert({
      ip: data.ip,
      reason: `Blocked from security alert ${data.alert_id}`,
      blocked_by: context.userId,
      active: true,
    }, { onConflict: "ip" });
    if (error) throw new Error(error.message);
    await (context.supabase as any)
      .from("security_alerts")
      .update({ resolved_at: new Date().toISOString(), resolved_by: context.userId })
      .eq("id", data.alert_id);
    return { ok: true };
  });
