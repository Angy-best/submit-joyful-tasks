import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

async function assertAdmin(supabase: any, userId: string) {
  const { data } = await supabase.rpc("has_role", { _user_id: userId, _role: "admin" as any });
  if (!data) throw new Error("Forbidden");
}

async function getCallerAdminRole(supabase: any, userId: string): Promise<"admin" | "junior_admin" | null> {
  const [{ data: isAdmin }, { data: isJunior }] = await Promise.all([
    supabase.rpc("has_role", { _user_id: userId, _role: "admin" as any }),
    supabase.rpc("has_role", { _user_id: userId, _role: "junior_admin" as any }),
  ]);
  if (isAdmin) return "admin";
  if (isJunior) return "junior_admin";
  return null;
}

async function assertAdminOrJunior(supabase: any, userId: string): Promise<"admin" | "junior_admin"> {
  const role = await getCallerAdminRole(supabase, userId);
  if (!role) throw new Error("Forbidden");
  return role;
}

export async function assertActiveUser(supabase: any, userId: string) {
  const { data } = await supabase.from("profiles").select("status").eq("id", userId).maybeSingle();
  const s = (data as any)?.status ?? "active";
  if (s === "deactivated") throw new Error("Your account is deactivated. Reactivate it in Profile to continue.");
  if (s === "deleted") throw new Error("This account has been deleted.");
  if (s === "suspended") throw new Error("Your account is suspended. Contact support.");
}


async function assertGate(supabase: any, userId: string) {
  const { data } = await supabase
    .from("admin_gate_sessions")
    .select("unlocked_until")
    .eq("user_id", userId)
    .maybeSingle();
  if (!data || new Date(data.unlocked_until).getTime() < Date.now()) {
    throw new Error("Gate locked");
  }
}

// ============ Gate ============

export const adminGateStatus = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const role = await getCallerAdminRole(context.supabase, context.userId);
    if (!role) return { admin: false, unlocked: false, role: null as null };
    if (role === "junior_admin") return { admin: true, unlocked: true, role };
    const { data } = await context.supabase
      .from("admin_gate_sessions")
      .select("unlocked_until")
      .eq("user_id", context.userId)
      .maybeSingle();
    const unlocked = !!data && new Date(data.unlocked_until).getTime() > Date.now();
    return { admin: true, unlocked, role };
  });

export const adminGateLogin = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ username: z.string().min(1), password: z.string().min(1) }).parse(i))
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: ok } = await supabaseAdmin.rpc("cmp_admin_password" as any, {
      _username: data.username,
      _password: data.password,
    });
    if (ok !== true) throw new Error("Invalid admin credentials");

    const until = new Date(Date.now() + 8 * 60 * 60 * 1000).toISOString();
    const { error: upErr } = await context.supabase
      .from("admin_gate_sessions")
      .upsert({ user_id: context.userId, unlocked_until: until });
    if (upErr) throw new Error(upErr.message);
    return { ok: true, unlocked_until: until };
  });

export const adminGateLogout = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await context.supabase.from("admin_gate_sessions").delete().eq("user_id", context.userId);
    return { ok: true };
  });

// ============ Admin credentials management ============

export const adminListAdmins = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context.supabase, context.userId);
    await assertGate(context.supabase, context.userId);
    const { data, error } = await context.supabase
      .from("admin_credentials")
      .select("id, username, password_plain, created_at")
      .order("created_at");
    if (error) throw new Error(error.message);
    return data ?? [];
  });

export const adminAddAdmin = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) =>
    z.object({ username: z.string().min(3).max(40), password: z.string().min(8).max(80) }).parse(i),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId);
    await assertGate(context.supabase, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: hashRow, error: hErr } = await supabaseAdmin.rpc("hash_admin_password" as any, {
      _password: data.password,
    });
    if (hErr || !hashRow) throw new Error(hErr?.message ?? "Could not hash");
    const { error } = await supabaseAdmin
      .from("admin_credentials")
      .insert({ username: data.username, password_hash: hashRow as unknown as string, password_plain: data.password, created_by: context.userId });
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const adminUpdateAdmin = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) =>
    z.object({
      id: z.string().uuid(),
      username: z.string().min(3).max(40),
      password: z.string().min(8).max(80).optional(),
    }).parse(i),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId);
    await assertGate(context.supabase, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: target } = await supabaseAdmin
      .from("admin_credentials").select("username").eq("id", data.id).maybeSingle();
    if (!target) throw new Error("Not found");
    if (target.username === "AJ101") throw new Error("AJ101 cannot be edited");
    const update: any = { username: data.username };
    if (data.password && data.password.length > 0) {
      const { data: hashRow, error: hErr } = await supabaseAdmin.rpc("hash_admin_password" as any, {
        _password: data.password,
      });
      if (hErr || !hashRow) throw new Error(hErr?.message ?? "Could not hash");
      update.password_hash = hashRow as unknown as string;
      update.password_plain = data.password;
    }
    const { error } = await supabaseAdmin.from("admin_credentials").update(update).eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const adminDeleteAdmin = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ id: z.string().uuid() }).parse(i))
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId);
    await assertGate(context.supabase, context.userId);
    const { data: target } = await context.supabase
      .from("admin_credentials")
      .select("username")
      .eq("id", data.id)
      .maybeSingle();
    if (target?.username === "AJ101") throw new Error("AJ101 cannot be removed");
    const { count } = await context.supabase
      .from("admin_credentials")
      .select("id", { count: "exact", head: true });
    if ((count ?? 0) <= 1) throw new Error("Cannot delete the last admin credential");
    const { error } = await context.supabase.from("admin_credentials").delete().eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });


// ============ Orders / Users / Services (existing) ============

export const adminListOrders = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const role = await assertAdminOrJunior(context.supabase, context.userId);
    const { data, error } = await context.supabase
      .from("orders")
      .select("id, order_code, service_name, user_id, price, status, expected_delivery, created_at")
      .order("created_at", { ascending: false })
      .limit(500);
    if (error) throw new Error(error.message);
    const rows = data ?? [];
    if (role === "junior_admin") {
      return rows.map((o: any) => ({ ...o, price: null }));
    }
    return rows;
  });

export const adminListUsers = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context.supabase, context.userId);
    const { data, error } = await context.supabase
      .from("profiles")
      .select("id, user_code, first_name, last_name, email, country, wallet_balance, created_at, status")
      .order("created_at", { ascending: false })
      .limit(1000);
    if (error) throw new Error(error.message);
    const ids = (data ?? []).map((u: any) => u.id);
    // Exclude admins and junior admins from the customer list — they're staff, not users.
    let staffIds = new Set<string>();
    if (ids.length) {
      const { data: staffRoles } = await context.supabase
        .from("user_roles").select("user_id, role").in("user_id", ids);
      for (const r of (staffRoles ?? []) as any[]) {
        if (r.role === "admin" || r.role === "junior_admin") staffIds.add(r.user_id);
      }
    }
    const customers = (data ?? []).filter((u: any) => !staffIds.has(u.id));
    const customerIds = customers.map((u: any) => u.id);
    let countsByUser: Record<string, number> = {};
    if (customerIds.length) {
      const { data: os } = await context.supabase
        .from("orders").select("user_id").in("user_id", customerIds);
      for (const o of (os ?? []) as any[]) {
        countsByUser[o.user_id] = (countsByUser[o.user_id] ?? 0) + 1;
      }
    }
    return customers.map((u: any) => ({ ...u, order_count: countsByUser[u.id] ?? 0 }));
  });


export const adminSetUserStatus = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) =>
    z.object({
      userId: z.string().uuid(),
      status: z.enum(["active", "suspended", "deactivated", "deleted"]),
    }).parse(i),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin
      .from("profiles").update({ status: data.status } as any).eq("id", data.userId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const adminUserDetail = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ userId: z.string().uuid() }).parse(i))
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId);
    const uid = data.userId;
    const [{ data: profile }, { data: orders }, { data: txs }] = await Promise.all([
      context.supabase.from("profiles").select("*").eq("id", uid).maybeSingle(),
      context.supabase.from("orders").select("id, order_code, service_name, price, status, created_at").eq("user_id", uid).order("created_at", { ascending: false }),
      context.supabase.from("wallet_transactions").select("*").eq("user_id", uid).order("created_at", { ascending: false }),
    ]);
    const deposits = (txs ?? []).filter((t: any) => t.type === "deposit").reduce((s: number, t: any) => s + Number(t.amount || 0), 0);
    const spent = (orders ?? []).reduce((s: number, o: any) => s + Number(o.price || 0), 0);
    return { profile, orders: orders ?? [], transactions: txs ?? [], totals: { deposits, spent, orderCount: (orders ?? []).length } };
  });

const UpdateOrderInput = z.object({
  orderId: z.string().uuid(),
  status: z.enum(["ordered","in_progress","waiting_for_client","completed","revision_requested","revision_in_progress","cancelled","archived","rejected"]).optional(),
  expected_delivery: z.string().optional(),
});
export const adminUpdateOrder = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => UpdateOrderInput.parse(i))
  .handler(async ({ data, context }) => {
    await assertAdminOrJunior(context.supabase, context.userId);
    const patch: any = {};
    if (data.status) patch.status = data.status;
    if (data.expected_delivery) patch.expected_delivery = data.expected_delivery;
    const { error } = await context.supabase.from("orders").update(patch).eq("id", data.orderId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const adminRejectOrder = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) =>
    z.object({ orderId: z.string().uuid(), reason: z.string().min(1).max(2000) }).parse(i),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: order, error: oErr } = await supabaseAdmin
      .from("orders").select("id, user_id, price, status, order_code, service_name").eq("id", data.orderId).maybeSingle();
    if (oErr || !order) throw new Error(oErr?.message ?? "Order not found");
    if ((order.status as string) === "rejected") throw new Error("Order already rejected");

    const price = Number(order.price || 0);
    const { data: profile, error: pErr } = await supabaseAdmin
      .from("profiles").select("wallet_balance").eq("id", order.user_id).maybeSingle();
    if (pErr || !profile) throw new Error(pErr?.message ?? "Profile not found");
    const newBalance = Number(profile.wallet_balance || 0) + price;

    const { error: upErr } = await supabaseAdmin
      .from("profiles").update({ wallet_balance: newBalance }).eq("id", order.user_id);
    if (upErr) throw new Error(upErr.message);

    const { error: txErr } = await supabaseAdmin.from("wallet_transactions").insert({
      user_id: order.user_id,
      amount: price,
      type: "refund",
      description: `Order rejected · ${order.order_code}`,
      order_id: order.id,
      balance_after: newBalance,
    });
    if (txErr) throw new Error(txErr.message);

    const { error: sErr } = await supabaseAdmin
      .from("orders").update({ status: "rejected" as any }).eq("id", order.id);
    if (sErr) throw new Error(sErr.message);

    await supabaseAdmin.from("user_messages").insert({
      user_id: order.user_id,
      sender_id: context.userId,
      subject: `Rejected Order · ${order.order_code}`,
      body: `Your order "${order.service_name}" was rejected.\n\nReason: ${data.reason}\n\nYou have been refunded $${price.toFixed(2)} to your wallet.`,
      category: "Rejected Order",
      color: "#f97316",
      cta_label: "View wallet",
      cta_href: "/wallet",
    });

    return { ok: true };
  });

export const adminOrderDetail = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ orderId: z.string().uuid() }).parse(i))
  .handler(async ({ data, context }) => {
    const role = await assertAdminOrJunior(context.supabase, context.userId);
    const { data: order } = await context.supabase.from("orders").select("*").eq("id", data.orderId).maybeSingle();
    if (!order) throw new Error("Not found");
    const { data: profile } = await context.supabase
      .from("profiles").select("id, user_code, first_name, last_name, email, country, phone").eq("id", order.user_id).maybeSingle();
    if (role === "junior_admin") {
      const stripped = { ...(order as any), price: null, unit_price: null, quantity: null };
      const strippedProfile = profile ? { id: (profile as any).id, user_code: (profile as any).user_code, first_name: (profile as any).first_name, last_name: (profile as any).last_name } : null;
      return { order: stripped, profile: strippedProfile, role };
    }
    return { order, profile, role };
  });

export const adminSignedUrl = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ path: z.string().min(1) }).parse(i))
  .handler(async ({ data, context }) => {
    await assertAdminOrJunior(context.supabase, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: signed, error } = await supabaseAdmin.storage.from("order-uploads").createSignedUrl(data.path, 300, { download: true });
    if (error || !signed) throw new Error(error?.message ?? "Could not sign");
    return { url: signed.signedUrl };
  });

export const adminSendOrderMessage = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) =>
    z.object({
      orderId: z.string().uuid(),
      subject: z.string().max(200).optional(),
      body: z.string().min(1),
      category: z.string().max(60).optional(),
      color: z.string().max(20).optional(),
      files: z.array(z.object({ name: z.string(), path: z.string(), size: z.number().optional(), mime: z.string().optional() })).optional(),
    }).parse(i),
  )
  .handler(async ({ data, context }) => {
    await assertAdminOrJunior(context.supabase, context.userId);
    const { data: order } = await context.supabase.from("orders").select("id, user_id, order_code, service_name, status").eq("id", data.orderId).maybeSingle();
    if (!order) throw new Error("Order not found");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    // If recipient user is deactivated/deleted, do not deliver messages.
    const { data: recipient } = await supabaseAdmin.from("profiles").select("status").eq("id", order.user_id).maybeSingle();
    const rStatus = (recipient as any)?.status ?? "active";
    if (rStatus === "deactivated" || rStatus === "deleted") {
      throw new Error(`Cannot send message: user is ${rStatus}`);
    }
    await supabaseAdmin.from("messages").insert({ order_id: order.id, sender_id: context.userId, is_admin: true, body: data.body });
    const { error } = await supabaseAdmin.from("user_messages").insert({
      user_id: order.user_id,
      sender_id: context.userId,
      subject: data.subject || `Update on order ${order.order_code}`,
      body: data.body,
      category: data.category ?? null,
      color: data.color ?? null,
      admin_files: data.files ?? [],
      cta_label: "View order",
      cta_href: `/orders/${order.id}`,
    });
    if (error) throw new Error(error.message);
    // If admin attached deliverable files, auto-mark order as completed
    if ((data.files?.length ?? 0) > 0 && (order.status as string) !== "completed" && (order.status as string) !== "rejected") {
      await supabaseAdmin.from("orders").update({ status: "completed" as any }).eq("id", order.id);
    }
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
      // Place new tasks at the BOTTOM of their category by using max(sort_order)+1
      const { data: maxRow } = await context.supabase
        .from("services").select("sort_order").eq("category", data.category)
        .order("sort_order", { ascending: false }).limit(1).maybeSingle();
      const nextSort = ((maxRow as any)?.sort_order ?? 0) + 1;
      const { error } = await context.supabase.from("services").insert({ ...data, sort_order: nextSort });
      if (error) throw new Error(error.message);
    }
    return { ok: true };
  });

export const adminStats = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) =>
    z.object({ from: z.string().optional(), to: z.string().optional() }).parse(i ?? {}),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId);
    const from = data.from ? new Date(data.from) : null;
    const to = data.to ? new Date(data.to) : null;
    const inRange = (iso: string) => {
      const d = new Date(iso).getTime();
      if (from && d < from.getTime()) return false;
      if (to && d > to.getTime()) return false;
      return true;
    };

    const { data: orders } = await context.supabase.from("orders").select("status, price, created_at").limit(5000);
    const { data: txs } = await context.supabase.from("wallet_transactions").select("amount, type, created_at").limit(5000);
    const { data: users } = await context.supabase.from("profiles").select("id, created_at").limit(5000);

    const ordersR = (orders ?? []).filter((o: any) => inRange(o.created_at));
    const txsR = (txs ?? []).filter((t: any) => inRange(t.created_at));
    const usersR = (users ?? []).filter((u: any) => inRange(u.created_at));
    const notRejected = (o: any) => (o.status as string) !== "rejected";

    const today = new Date(); today.setHours(0,0,0,0);
    return {
      todayCount: (orders ?? []).filter((o: any) => new Date(o.created_at) >= today && notRejected(o)).length,
      orderCount: ordersR.filter(notRejected).length,
      inProgress: (orders ?? []).filter((o: any) => o.status === "in_progress").length,
      completed: (orders ?? []).filter((o: any) => o.status === "completed").length,
      pendingRev: (orders ?? []).filter((o: any) => o.status === "revision_requested").length,
      revenue: ordersR.filter(notRejected).reduce((s: number, o: any) => s + Number(o.price || 0), 0),
      deposits: txsR.filter((t: any) => t.type === "deposit").reduce((s: number, t: any) => s + Number(t.amount || 0), 0),
      userCount: usersR.length,
      totalUsers: (users ?? []).length,
    };
  });

export const promoteSelfToAdmin = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { count } = await context.supabase
      .from("user_roles").select("*", { count: "exact", head: true }).eq("role", "admin");
    if ((count ?? 0) > 0) throw new Error("Admin already exists");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin.from("user_roles").insert({ user_id: context.userId, role: "admin" });
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const adminListNotifications = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const role = await assertAdminOrJunior(context.supabase, context.userId);
    // junior admins only see order-related notifications (no support/bug reports)
    const skipSupport = role === "junior_admin";
    const [ordersR, ticketsR, msgsR, repliesR] = await Promise.all([
      context.supabase.from("orders").select("id,order_code,service_name,status,created_at,user_id,updated_at").order("created_at", { ascending: false }).limit(100),
      context.supabase.from("support_tickets").select("id,subject,body,status,created_at,updated_at,user_id").order("updated_at", { ascending: false }).limit(100),
      context.supabase.from("messages").select("id,order_id,body,created_at,sender_id,is_admin").eq("is_admin", false).order("created_at", { ascending: false }).limit(100),
      context.supabase.from("support_replies").select("id,ticket_id,body,created_at,author_id,from_admin").eq("from_admin", false).order("created_at", { ascending: false }).limit(100),
    ]);
    const notifications: any[] = [];
    for (const o of ordersR.data ?? []) {
      notifications.push({ key: `order-new-${o.id}`, kind: "new_order", title: `New order · ${o.order_code}`, body: o.service_name, at: o.created_at, href: `/admin/orders/${o.id}`, status: o.status });
      if (o.status === "revision_requested") notifications.push({ key: `order-rev-${o.id}-${o.updated_at}`, kind: "revision", title: `Revision requested · ${o.order_code}`, body: o.service_name, at: o.updated_at, href: `/admin/orders/${o.id}`, status: o.status });
    }
    for (const t of ticketsR.data ?? []) if (!skipSupport) notifications.push({ key: `ticket-${t.id}`, kind: "support", title: `Support: ${t.subject}`, body: t.body?.slice(0, 140) ?? "", at: t.updated_at ?? t.created_at, href: `/admin/support` });
    for (const r of repliesR.data ?? []) if (!skipSupport) notifications.push({ key: `reply-${r.id}`, kind: "bug_report", title: "Ticket reply from user", body: r.body?.slice(0, 140) ?? "", at: r.created_at, href: `/admin/support` });
    for (const m of msgsR.data ?? []) notifications.push({ key: `msg-${m.id}`, kind: "order_message", title: "Order message from user", body: m.body?.slice(0, 140) ?? "", at: m.created_at, href: `/admin/orders/${m.order_id}` });
    notifications.sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime());
    return notifications.slice(0, 200);
  });

export const adminDeleteService = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ id: z.string().uuid() }).parse(i))
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId);
    const { error } = await context.supabase.from("services").delete().eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const adminDeleteCategory = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ category: z.string().min(1) }).parse(i))
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId);
    const { error } = await context.supabase.from("services").delete().eq("category", data.category);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

// ============ Junior admins ============

export const getMyAdminRole = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const role = await getCallerAdminRole(context.supabase, context.userId);
    return { role };
  });

export const adminListJuniors = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context.supabase, context.userId);
    const { data: roles, error } = await context.supabase
      .from("user_roles").select("user_id, created_at").eq("role", "junior_admin");
    if (error) throw new Error(error.message);
    const ids = (roles ?? []).map((r: any) => r.user_id);
    if (ids.length === 0) return [];
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: profiles } = await context.supabase
      .from("profiles").select("id, first_name, email").in("id", ids);
    const byId = new Map((profiles ?? []).map((p: any) => [p.id, p]));
    const results: any[] = [];
    for (const r of (roles ?? []) as any[]) {
      const p: any = byId.get(r.user_id) ?? {};
      const email = (p.email ?? "") as string;
      const username = p.first_name || email.replace(/@junior\.local$/, "");
      let password_plain: string | null = null;
      try {
        const { data: u } = await supabaseAdmin.auth.admin.getUserById(r.user_id);
        password_plain = ((u?.user?.user_metadata as any)?.password_plain as string) ?? null;
      } catch { /* ignore */ }
      results.push({ id: r.user_id, username, password_plain, created_at: r.created_at });
    }
    return results;
  });

export const adminAddJunior = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) =>
    z.object({ username: z.string().min(3).max(40).regex(/^[a-zA-Z0-9._-]+$/), password: z.string().min(8).max(80) }).parse(i),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId);
    await assertGate(context.supabase, context.userId);
    const email = `${data.username.toLowerCase()}@junior.local`;
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: created, error } = await supabaseAdmin.auth.admin.createUser({
      email,
      password: data.password,
      email_confirm: true,
      user_metadata: { first_name: data.username, junior_admin: true, password_plain: data.password },
    });
    if (error || !created?.user) throw new Error(error?.message ?? "Could not create junior admin");
    await supabaseAdmin.from("user_roles").delete().eq("user_id", created.user.id);
    const { error: rErr } = await supabaseAdmin.from("user_roles").insert({ user_id: created.user.id, role: "junior_admin" as any });
    if (rErr) throw new Error(rErr.message);
    return { ok: true, email };
  });

export const adminUpdateJunior = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) =>
    z.object({
      userId: z.string().uuid(),
      username: z.string().min(3).max(40).regex(/^[a-zA-Z0-9._-]+$/),
      password: z.string().min(8).max(80).optional(),
    }).parse(i),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId);
    await assertGate(context.supabase, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: isAdmin } = await supabaseAdmin.rpc("has_role", { _user_id: data.userId, _role: "admin" as any });
    if (isAdmin) throw new Error("Refusing to edit a full admin");
    const email = `${data.username.toLowerCase()}@junior.local`;
    let existingPlain: string | null = null;
    try {
      const { data: u } = await supabaseAdmin.auth.admin.getUserById(data.userId);
      existingPlain = ((u?.user?.user_metadata as any)?.password_plain as string) ?? null;
    } catch { /* ignore */ }
    const attrs: any = {
      email,
      user_metadata: {
        first_name: data.username,
        junior_admin: true,
        password_plain: data.password && data.password.length > 0 ? data.password : existingPlain,
      },
    };
    if (data.password && data.password.length > 0) attrs.password = data.password;
    const { error: uErr } = await supabaseAdmin.auth.admin.updateUserById(data.userId, attrs);
    if (uErr) throw new Error(uErr.message);
    await supabaseAdmin.from("profiles").update({ first_name: data.username, email }).eq("id", data.userId);
    return { ok: true };
  });

export const adminDeleteJunior = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ userId: z.string().uuid() }).parse(i))
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId);
    await assertGate(context.supabase, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: isAdmin } = await supabaseAdmin.rpc("has_role", { _user_id: data.userId, _role: "admin" as any });
    if (isAdmin) throw new Error("Refusing to delete a full admin");
    const { error } = await supabaseAdmin.auth.admin.deleteUser(data.userId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });
