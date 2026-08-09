import { supabaseAdmin } from "@/integrations/supabase/client.server";

type AttemptContext = {
  ip: string | null;
  userAgent: string;
};

function describeDevice(userAgent: string) {
  const ua = userAgent.toLowerCase();
  const deviceName = /iphone/.test(ua) ? "iPhone" : /ipad/.test(ua) ? "iPad" : /android/.test(ua) ? "Android" : /windows/.test(ua) ? "Windows PC" : /macintosh|mac os/.test(ua) ? "Mac" : /linux/.test(ua) ? "Linux" : "Unknown device";
  const browser = /edg\//.test(ua) ? "Edge" : /chrome\//.test(ua) ? "Chrome" : /firefox\//.test(ua) ? "Firefox" : /safari\//.test(ua) ? "Safari" : "Unknown";
  return { deviceName, browser };
}

async function isBlocked(ip: string | null) {
  if (!ip) return false;
  const { data } = await (supabaseAdmin as any)
    .from("blocked_ips")
    .select("id")
    .eq("ip", ip)
    .eq("active", true)
    .maybeSingle();
  return !!data;
}

export async function checkLoginIp(context: AttemptContext) {
  return { blocked: await isBlocked(context.ip) };
}

async function createAlertOnce(input: {
  kind: string;
  title: string;
  body: string;
  userId: string | null;
  ip: string | null;
  details: Record<string, unknown>;
}) {
  const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  let query = (supabaseAdmin as any)
    .from("security_alerts")
    .select("id")
    .eq("kind", input.kind)
    .gte("created_at", since)
    .is("resolved_at", null);
  query = input.userId ? query.eq("user_id", input.userId) : query.is("user_id", null);
  if (input.ip) query = query.eq("ip", input.ip);
  const { data: existing } = await query.limit(1);
  if (existing?.length) return;
  await (supabaseAdmin as any).from("security_alerts").insert({
    kind: input.kind,
    priority: "high",
    title: input.title,
    body: input.body,
    user_id: input.userId,
    ip: input.ip,
    details: input.details,
  });
}

export async function recordCustomerLoginFailure(email: string, context: AttemptContext) {
  const normalizedEmail = email.trim().toLowerCase();
  const { data: profile } = await (supabaseAdmin as any)
    .from("profiles")
    .select("id, first_name, last_name, email, country, phone, user_code")
    .ilike("email", normalizedEmail)
    .maybeSingle();
  const device = describeDevice(context.userAgent);
  await (supabaseAdmin as any).from("security_login_attempts").insert({
    user_id: profile?.id ?? null,
    email: normalizedEmail,
    attempt_type: "customer_login",
    succeeded: false,
    ip: context.ip,
    user_agent: context.userAgent,
    device_name: device.deviceName,
    browser: device.browser,
    country: profile?.country ?? null,
  });
  const since = new Date(Date.now() - 3 * 24 * 60 * 60 * 1000).toISOString();
  let countQuery = (supabaseAdmin as any)
    .from("security_login_attempts")
    .select("id", { count: "exact", head: true })
    .eq("attempt_type", "customer_login")
    .eq("succeeded", false)
    .gte("created_at", since);
  countQuery = profile?.id ? countQuery.eq("user_id", profile.id) : countQuery.eq("email", normalizedEmail);
  const { count } = await countQuery;
  if ((count ?? 0) >= 5) {
    await createAlertOnce({
      kind: "multiple_failed_customer_logins",
      title: "Multiple Failed Customer Login Attempts",
      body: `${profile ? `${profile.first_name ?? ""} ${profile.last_name ?? ""}`.trim() || profile.email : normalizedEmail} had ${count} failed login attempts within 3 days.`,
      userId: profile?.id ?? null,
      ip: context.ip,
      details: { ...profile, attempts: count, device: device.deviceName, browser: device.browser },
    });
  }
  return { blocked: await isBlocked(context.ip) };
}

export async function recordAdminGateAttempt(userId: string, succeeded: boolean, context: AttemptContext) {
  const device = describeDevice(context.userAgent);
  const { data: profile } = await (supabaseAdmin as any)
    .from("profiles")
    .select("id, first_name, last_name, email, country, phone, user_code")
    .eq("id", userId)
    .maybeSingle();
  const { data: knownDevice } = succeeded
    ? await (supabaseAdmin as any)
      .from("security_login_attempts")
      .select("id")
      .eq("user_id", userId)
      .eq("attempt_type", "admin_gate")
      .eq("succeeded", true)
      .eq("device_name", device.deviceName)
      .eq("browser", device.browser)
      .limit(1)
    : { data: [] };
  await (supabaseAdmin as any).from("security_login_attempts").insert({
    user_id: userId,
    email: profile?.email ?? null,
    attempt_type: "admin_gate",
    succeeded,
    ip: context.ip,
    user_agent: context.userAgent,
    device_name: device.deviceName,
    browser: device.browser,
    country: profile?.country ?? null,
  });
  if (succeeded) {
    if (!knownDevice?.length) {
      await createAlertOnce({
        kind: "unknown_admin_device",
        title: "New Admin Login from Unknown Device",
        body: `Administrator access was completed from a new ${device.deviceName} using ${device.browser}.`,
        userId,
        ip: context.ip,
        details: { ...profile, device: device.deviceName, browser: device.browser },
      });
    }
    return { forceReauth: false };
  }

  const dayStart = new Date();
  dayStart.setHours(0, 0, 0, 0);
  const { count: dailyCount } = await (supabaseAdmin as any)
    .from("security_login_attempts")
    .select("id", { count: "exact", head: true })
    .eq("attempt_type", "admin_gate")
    .eq("user_id", userId)
    .eq("succeeded", false)
    .gte("created_at", dayStart.toISOString());

  const threeDaysAgo = new Date(Date.now() - 3 * 24 * 60 * 60 * 1000).toISOString();
  const { count: threeDayCount } = await (supabaseAdmin as any)
    .from("security_login_attempts")
    .select("id", { count: "exact", head: true })
    .eq("attempt_type", "admin_gate")
    .eq("user_id", userId)
    .eq("succeeded", false)
    .gte("created_at", threeDaysAgo);
  if ((threeDayCount ?? 0) >= 3) {
    await createAlertOnce({
      kind: "failed_admin_access",
      title: "Repeated Failed Administrator Access",
      body: `${profile ? `${profile.first_name ?? ""} ${profile.last_name ?? ""}`.trim() || profile.email : "A user"} repeatedly failed the administrator sign-in.`,
      userId,
      ip: context.ip,
      details: { ...profile, attempts: threeDayCount, device: device.deviceName, browser: device.browser },
    });
  }
  return { forceReauth: (dailyCount ?? 0) >= 3 };
}
