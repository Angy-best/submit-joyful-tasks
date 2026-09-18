import { calculationFields, deliverySchema } from "@/lib/service-rules";
import { createServerFn } from "@tanstack/react-start";
import { getRequestHeader } from "@tanstack/react-start/server";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { recordAdminGateAttempt } from "@/lib/login-security.server";

async function assertAdmin(supabase: any, userId: string) {
  const { data } = await supabase
    .from("user_roles")
    .select("id")
    .eq("user_id", userId)
    .eq("role", "admin" as any)
    .maybeSingle();
  if (!data) throw new Error("Forbidden");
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
    const { data: isAdmin } = await context.supabase
      .from("user_roles")
      .select("id")
      .eq("user_id", context.userId)
      .eq("role", "admin" as any)
      .maybeSingle();
    if (!isAdmin) return { admin: false, unlocked: false, role: null as null };
    const { data } = await context.supabase
      .from("admin_gate_sessions")
      .select("unlocked_until")
      .eq("user_id", context.userId)
      .maybeSingle();
    const unlocked = !!data && new Date(data.unlocked_until).getTime() > Date.now();
    return { admin: true, unlocked, role: "admin" as const };
  });

export const adminGateLogin = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ username: z.string().min(1), password: z.string().min(1) }).parse(i))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const forwarded = getRequestHeader("x-forwarded-for") ?? getRequestHeader("cf-connecting-ip") ?? "";
    const attemptContext = {
      ip: forwarded.split(",")[0]?.trim() || null,
      userAgent: getRequestHeader("user-agent") ?? "",
    };
    const { data: ok } = await supabaseAdmin.rpc("cmp_admin_password" as any, {
      _username: data.username,
      _password: data.password,
    });
    if (ok !== true) {
      const result = await recordAdminGateAttempt(context.userId, false, attemptContext);
      if (result.forceReauth) return { ok: false as const, force_reauth: true, unlocked_until: null };
      throw new Error("Invalid admin credentials");
    }

    const { data: isAdmin } = await supabaseAdmin
      .from("user_roles")
      .select("id")
      .eq("user_id", context.userId)
      .eq("role", "admin" as any)
      .maybeSingle();
    if (!isAdmin) {
      const { error: roleErr } = await supabaseAdmin
        .from("user_roles")
        .insert({ user_id: context.userId, role: "admin" as any });
      if (roleErr && roleErr.code !== "23505") throw new Error(roleErr.message);
    }

    const until = new Date(Date.now() + 8 * 60 * 60 * 1000).toISOString();
    const { error: upErr } = await context.supabase
      .from("admin_gate_sessions")
      .upsert({ user_id: context.userId, unlocked_until: until });
    if (upErr) throw new Error(upErr.message);
    await recordAdminGateAttempt(context.userId, true, attemptContext);
    return { ok: true as const, force_reauth: false, unlocked_until: until };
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
    await assertAdmin(context.supabase, context.userId);
    const { data, error } = await context.supabase
      .from("orders")
      .select("id, order_code, service_name, user_id, price, status, expected_delivery, created_at, extended_at")
      .order("created_at", { ascending: false })
      .limit(500);
    if (error) throw new Error(error.message);
    return data ?? [];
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
    // Username/password admins live in admin_credentials, not profiles. Every profile row is a real signup user.
    const customers = (data ?? []).filter((u: any) => !(u.email ?? "").endsWith("@junior.local"));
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
    const [{ data: profile }, { data: orders }, { data: txs }, { data: history }] = await Promise.all([
      context.supabase.from("profiles").select("*").eq("id", uid).maybeSingle(),
      context.supabase.from("orders").select("id, order_code, service_name, price, status, created_at").eq("user_id", uid).order("created_at", { ascending: false }),
      context.supabase.from("wallet_transactions").select("*").eq("user_id", uid).order("created_at", { ascending: false }),
      context.supabase.from("profile_change_history").select("*").eq("user_id", uid).order("created_at", { ascending: false }),
    ]);
    const deposits = (txs ?? []).filter((t: any) => t.type === "deposit").reduce((s: number, t: any) => s + Number(t.amount || 0), 0);
    const spent = (orders ?? []).reduce((s: number, o: any) => s + Number(o.price || 0), 0);
    return { profile, orders: orders ?? [], transactions: txs ?? [], history: history ?? [], totals: { deposits, spent, orderCount: (orders ?? []).length } };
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
    await assertAdmin(context.supabase, context.userId);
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
    const { data: orderRow, error: oErr } = await supabaseAdmin
      .from("orders" as any)
      .select("id, user_id, price, status, order_code, service_name, service_id, rejection_refunded_at")
      .eq("id", data.orderId)
      .maybeSingle();
    if (oErr || !orderRow) throw new Error(oErr?.message ?? "Order not found");
    const order = orderRow as any;

    let serviceSlug: string | null = null;
    if (order.service_id) {
      const { data: svc } = await supabaseAdmin
        .from("services").select("slug").eq("id", order.service_id).maybeSingle();
      serviceSlug = (svc?.slug as string) ?? null;
    }
    const reorderHref = serviceSlug ? `/order/${serviceSlug}` : "/services";

    if ((order.status as string) === "rejected") {
      return { ok: true, alreadyRejected: true };
    }

    const rejectedAt = new Date().toISOString();
    const { data: lockedOrderRow, error: lockErr } = await supabaseAdmin
      .from("orders" as any)
      .update({
        status: "rejected" as any,
        rejection_reason: data.reason.trim(),
        rejected_at: rejectedAt,
        rejected_by: context.userId,
        reorder_href: reorderHref,
      } as any)
      .eq("id", order.id)
      .filter("status", "neq", "rejected")
      .select("id, user_id, price, order_code, service_name")
      .maybeSingle();
    if (lockErr) throw new Error(lockErr.message);
    if (!lockedOrderRow) return { ok: true, alreadyRejected: true };

    const price = Number(order.price || 0);
    const refundDescription = `Order rejected: ${order.order_code}`;
    const { data: existingRefund } = await supabaseAdmin
      .from("wallet_transactions")
      .select("id")
      .eq("order_id", order.id)
      .eq("type", "refund")
      .eq("description", refundDescription)
      .limit(1)
      .maybeSingle();

    if (!existingRefund && price > 0) {
      const { data: profile, error: pErr } = await supabaseAdmin
        .from("profiles").select("wallet_balance").eq("id", order.user_id).maybeSingle();
      if (pErr || !profile) throw new Error(pErr?.message ?? "Profile not found");
      const newBalance = Math.round((Number(profile.wallet_balance || 0) + price) * 100) / 100;

      const { error: upErr } = await supabaseAdmin
        .from("profiles").update({ wallet_balance: newBalance }).eq("id", order.user_id);
      if (upErr) throw new Error(upErr.message);

      const { error: txErr } = await supabaseAdmin.from("wallet_transactions").insert({
        user_id: order.user_id,
        amount: price,
        type: "refund",
        description: refundDescription,
        order_id: order.id,
        balance_after: newBalance,
      });
      if (txErr) throw new Error(txErr.message);
    }

    await supabaseAdmin
      .from("orders" as any)
      .update({ rejection_refunded_at: new Date().toISOString() } as any)
      .eq("id", order.id)
      .is("rejection_refunded_at", null);

    const { data: existingMessage } = await supabaseAdmin
      .from("user_messages")
      .select("id")
      .eq("user_id", order.user_id)
      .eq("category", "Rejected Order")
      .ilike("subject", `%${order.order_code}%`)
      .limit(1)
      .maybeSingle();
    if (!existingMessage) {
      const fullReason = data.reason.trim();
      const shortReason = fullReason.length > 90 ? `${fullReason.slice(0, 90).trimEnd()}......` : fullReason;
      await supabaseAdmin.from("user_messages").insert({
        user_id: order.user_id,
        sender_id: context.userId,
        subject: `Rejected Order: ${order.order_code}`,
        body: `Your order "${order.service_name}" was rejected.\n\nReason: ${shortReason}\n\nOpen the order to read the full reason. You have been refunded $${price.toFixed(2)} to your wallet.`,
        category: "Rejected Order",
        color: "#ef4444",
        cta_label: "Open order",
        cta_href: `/orders/${order.id}`,
      });
    }

    return { ok: true };
  });

export const adminOrderDetail = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ orderId: z.string().uuid() }).parse(i))
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId);
    const { data: order } = await context.supabase.from("orders").select("*").eq("id", data.orderId).maybeSingle();
    if (!order) throw new Error("Not found");
    const { data: profile } = await context.supabase
      .from("profiles").select("id, user_code, first_name, last_name, email, country, phone").eq("id", order.user_id).maybeSingle();
    const { data: messages } = await context.supabase
      .from("messages").select("id, body, is_admin, created_at, sender_id").eq("order_id", order.id).order("created_at", { ascending: true });
    return { order, profile, messages: messages ?? [], role: "admin" as const };
  });

export const adminSignedUrl = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ path: z.string().min(1) }).parse(i))
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId);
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
      customerUrl: z.string().url().max(2000).optional(),
      bodyFile: z.string().max(200000).optional(),
      category: z.string().max(60).optional(),
      color: z.string().max(20).optional(),
      files: z.array(z.object({ name: z.string(), path: z.string(), size: z.number().optional(), mime: z.string().optional() })).optional(),
    }).parse(i),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId);
    const { data: order } = await context.supabase.from("orders").select("id, user_id, order_code, service_name, status, completed_files").eq("id", data.orderId).maybeSingle();
    if (!order) throw new Error("Order not found");
    if ((order.status as string) === "cancelled") throw new Error("Cancelled orders are read-only");
    if ((order.status as string) === "rejected") throw new Error("Rejected orders are read-only");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: recipient } = await supabaseAdmin.from("profiles").select("status").eq("id", order.user_id).maybeSingle();
    const rStatus = (recipient as any)?.status ?? "active";
    if (rStatus === "deactivated" || rStatus === "deleted") {
      throw new Error(`Cannot submit: user is ${rStatus}`);
    }
    // Task chat message stays inside the order thread; no inbox notification for plain chat.
    const messageBody = data.customerUrl ? `${data.body}\n\n${data.customerUrl}` : data.body;
    await supabaseAdmin.from("messages").insert({ order_id: order.id, sender_id: context.userId, is_admin: true, body: messageBody });

    const bodyFile = (data.bodyFile ?? "").trim();
    const hasFiles = (data.files?.length ?? 0) > 0;
    // Either attached deliverable files OR a written body file completes the task.
    if (hasFiles || bodyFile) {
      const existing = Array.isArray((order as any).completed_files) ? (order as any).completed_files : [];
      const merged = [...existing, ...(data.files ?? [])];
      const patch: any = { completed_files: merged };
      if (bodyFile) patch.delivery_body = bodyFile;
      if ((order.status as string) !== "completed" && (order.status as string) !== "rejected") {
        patch.status = "completed";
      }
      // The revision window is measured from the latest delivery.
      if ((order.status as string) !== "rejected") {
        patch.completed_at = new Date().toISOString();
      }
      const { error } = await supabaseAdmin.from("orders").update(patch).eq("id", order.id);
      if (error) throw new Error(error.message);

      await supabaseAdmin.from("user_messages").insert({
        user_id: order.user_id,
        sender_id: context.userId,
        subject: `Task delivered: ${order.order_code}`,
        body: `Your task "${order.service_name}" has been delivered. Open the order to view the details and download your work.`,
        category: "Task Delivered",
        color: "#16a34a",
        cta_label: "Open order",
        cta_href: `/orders/${order.id}`,
      });
    }
    return { ok: true };
  });


export const signOrderDeliverable = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ orderId: z.string().uuid(), path: z.string().min(1) }).parse(i))
  .handler(async ({ data, context }) => {
    const { data: order } = await context.supabase.from("orders").select("id, user_id, completed_files").eq("id", data.orderId).maybeSingle();
    if (!order) throw new Error("Order not found");
    const isOwner = order.user_id === context.userId;
    let isAdmin = false;
    if (!isOwner) {
      const { data: role } = await context.supabase.from("user_roles").select("role").eq("user_id", context.userId).eq("role", "admin").maybeSingle();
      isAdmin = !!role;
    }
    if (!isOwner && !isAdmin) throw new Error("Not allowed");
    // Allow files stored on the order (completed_files) OR attached to any revision on this order (attachments/admin_files).
    const files: any[] = Array.isArray((order as any).completed_files) ? (order as any).completed_files : [];
    let allowed = files.some((f) => f.path === data.path);
    if (!allowed) {
      const { data: revs } = await context.supabase.from("revisions").select("attachments, admin_files").eq("order_id", data.orderId);
      for (const r of revs ?? []) {
        const a1: any[] = Array.isArray((r as any).attachments) ? (r as any).attachments : [];
        const a2: any[] = Array.isArray((r as any).admin_files) ? (r as any).admin_files : [];
        if (a1.some((f) => f.path === data.path) || a2.some((f) => f.path === data.path)) { allowed = true; break; }
      }
    }
    if (!allowed) throw new Error("Not allowed");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: signed, error } = await supabaseAdmin.storage.from("order-uploads").createSignedUrl(data.path, 300, { download: true });
    if (error || !signed) throw new Error(error?.message ?? "Failed");
    return { url: signed.signedUrl };
  });

export const adminSubmitRevision = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) =>
    z.object({
      revisionId: z.string().uuid(),
      message: z.string().max(4000).optional(),
      files: z.array(z.object({ name: z.string(), path: z.string(), size: z.number().optional(), mime: z.string().optional() })).optional(),
    }).parse(i),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: rev } = await supabaseAdmin.from("revisions").select("id, order_id, admin_replied_at, user_id").eq("id", data.revisionId).maybeSingle();
    if (!rev) throw new Error("Revision not found");
    if ((rev as any).admin_replied_at) throw new Error("Revision already submitted");
    const { data: revisionOrder } = await supabaseAdmin.from("orders").select("status").eq("id", (rev as any).order_id).maybeSingle();
    if (["cancelled", "rejected"].includes(String((revisionOrder as any)?.status ?? ""))) throw new Error("This order is read-only");
    if (!data.message?.trim() && (data.files?.length ?? 0) === 0) throw new Error("Add a message or file");
    const { error: uErr } = await supabaseAdmin.from("revisions").update({
      admin_message: data.message?.trim() || null,
      admin_files: (data.files ?? []) as any,
      admin_replied_at: new Date().toISOString(),
    } as any).eq("id", data.revisionId);
    if (uErr) throw new Error(uErr.message);
    // Return order to completed
    const { error: oErr } = await supabaseAdmin.from("orders").update({ status: "completed" as any, updated_at: new Date().toISOString(), completed_at: new Date().toISOString() } as any).eq("id", (rev as any).order_id);
    if (oErr) throw new Error(oErr.message);
    // Notify user that their revision has been delivered.
    const { data: orderRow } = await supabaseAdmin.from("orders").select("id, order_code, service_name, user_id").eq("id", (rev as any).order_id).maybeSingle();
    if (orderRow) {
      await supabaseAdmin.from("user_messages").insert({
        user_id: (orderRow as any).user_id,
        sender_id: context.userId,
        subject: `Revision delivered: ${(orderRow as any).order_code}`,
        body: `Your revision on "${(orderRow as any).service_name}" has been delivered. Open the order to view details and download the files.`,
        category: "Revision Delivered",
        color: "#16a34a",
        cta_label: "Open order",
        cta_href: `/orders/${(orderRow as any).id}`,
      });
    }
    return { ok: true };
  });

export const listOrderRevisions = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ orderId: z.string().uuid() }).parse(i))
  .handler(async ({ data, context }) => {
    // RLS already limits: owner sees own; admin sees all.
    const { data: revs, error } = await context.supabase
      .from("revisions")
      .select("id, order_id, user_id, notes, attachments, admin_message, admin_files, admin_replied_at, created_at")
      .eq("order_id", data.orderId)
      .order("created_at", { ascending: true });
    if (error) throw new Error(error.message);
    return revs ?? [];
  });



const FIELD_KEYS = [
  "task_title","brief_instructions","length","input_text","dimensions_px",
  "file_upload","audio_upload","image_upload","document_upload","video_upload","spreadsheet_upload",
] as const;

const UpsertServiceInput = z.object({
  id: z.string().uuid().optional(),
  category: z.string().min(1),
  name: z.string().min(1),
  slug: z.string().min(1),
  pricing_model: z.enum(["per_word","per_minute","per_slide","per_page","per_email","per_design","per_project"]),
  unit_price: z.number().nonnegative(),
  delivery_days: z.number().int().positive(),
  calculation_field: z.enum(calculationFields),
  delivery_config: deliverySchema,
  active: z.boolean().default(true),
  description: z.string().optional().default(""),
  required_fields: z.array(z.enum(FIELD_KEYS)).optional(),
  optional_fields: z.array(z.enum(FIELD_KEYS)).optional(),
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

    const [{ data: orders }, { data: txs }, { data: users }, { data: revs }] = await Promise.all([
      context.supabase.from("orders").select("id, service_id, service_name, category, status, price, user_id, revision_count, expected_delivery, submitted_files, created_at").limit(10000),
      context.supabase.from("wallet_transactions").select("amount, type, description, user_id, order_id, created_at").limit(10000),
      context.supabase.from("profiles").select("id, first_name, last_name, email, country, wallet_balance, created_at").limit(10000),
      context.supabase.from("revisions").select("id, order_id, created_at").limit(10000),
    ]);

    const allOrders = orders ?? [];
    const allTxs = txs ?? [];
    const allUsers = users ?? [];
    const ordersR = allOrders.filter((o: any) => inRange(o.created_at));
    const txsR = allTxs.filter((t: any) => inRange(t.created_at));
    const usersR = allUsers.filter((u: any) => inRange(u.created_at));
    const notRejected = (o: any) => (o.status as string) !== "rejected";

    const today = new Date(); today.setHours(0,0,0,0);
    const startWeek = new Date(today); startWeek.setDate(startWeek.getDate() - 6);
    const startMonth = new Date(today); startMonth.setDate(1);
    const startYear = new Date(today); startYear.setMonth(0, 1);
    const prevMonthEnd = new Date(startMonth); prevMonthEnd.setDate(0);
    const prevMonthStart = new Date(prevMonthEnd); prevMonthStart.setDate(1);

    // ==== Overview counts ====
    const revisionRequestsCount = allOrders.filter((o: any) => o.status === "revision_requested").length;
    const cancelledCount = allOrders.filter((o: any) => o.status === "cancelled").length;
    const pendingCount = allOrders.filter((o: any) => o.status === "ordered" || o.status === "in_progress" || o.status === "waiting_for_client").length;
    const rejectedCount = allOrders.filter((o: any) => o.status === "rejected").length;
    const overdueCount = allOrders.filter((o: any) => {
      if (!o.expected_delivery) return false;
      if (o.status === "completed" || o.status === "rejected" || o.status === "cancelled") return false;
      return new Date(o.expected_delivery).getTime() < today.getTime();
    }).length;
    const totalFiles = allOrders.reduce((s: number, o: any) => s + (Array.isArray(o.submitted_files) ? o.submitted_files.length : 0), 0);

    const completedBy = (start: Date, end?: Date) => allOrders.filter((o: any) => {
      if (o.status !== "completed") return false;
      const t = new Date(o.created_at).getTime();
      if (t < start.getTime()) return false;
      if (end && t > end.getTime()) return false;
      return true;
    }).length;
    const endOfToday = new Date(today); endOfToday.setHours(23,59,59,999);

    // ==== Refund total: dedupe by order_id so the same order refunded multiple times
    // (e.g. from repeated rejections) is not double counted. Refunds without an
    // order_id are summed as-is. Money clawed back with a revoked wallet credit code
    // never left the platform, so those rows are not refunds and are excluded.
    const isCreditClawback = (t: any) =>
      String(t?.description ?? "").toLowerCase().includes("wallet credit code");
    const refundByOrder: Record<string, number> = {};
    let refundNoOrder = 0;
    for (const t of allTxs.filter((t: any) => t.type === "refund" && !isCreditClawback(t))) {
      const amt = Number(t.amount || 0);
      if (t.order_id) refundByOrder[t.order_id] = Math.max(refundByOrder[t.order_id] ?? 0, amt);
      else refundNoOrder += amt;
    }
    // Rejected and cancelled orders are always refunded to the user, so their full
    // price counts toward Refund Total even if the refund transaction is missing.
    for (const o of allOrders.filter((o: any) => o.status === "rejected" || o.status === "cancelled")) {
      if (!(o.id in refundByOrder)) refundByOrder[o.id] = Number(o.price || 0);
    }
    const refundTotal = Object.values(refundByOrder).reduce((s, v) => s + v, 0) + refundNoOrder;

    // ==== Wallet deposit totals ====
    // Total wallet deposited = external funds users paid into their wallets (type='deposit').
    // This value is monotonic: it never decreases when a user places an order (order spend
    // is money moving inside Submit Tasks, not money leaving the deposit ledger).
    const depositsAllTime = allTxs.filter((t: any) => t.type === "deposit").reduce((s: number, t: any) => s + Number(t.amount || 0), 0);
    const depositsInRange = txsR.filter((t: any) => t.type === "deposit").reduce((s: number, t: any) => s + Number(t.amount || 0), 0);
    // Current holdings across all user wallets (from profiles table, ground truth).
    const walletBalanceTotal = allUsers.reduce((s: number, u: any) => s + Number(u.wallet_balance || 0), 0);
    // Total order balance = money users have spent on orders that are still live.
    // Rejected and cancelled orders were refunded to the user, so they are removed
    // entirely (their amount is deducted, and they never appear in the breakdown).
    const isRefundedOrder = (o: any) => o.status === "rejected" || o.status === "cancelled";
    const countedOrders = allOrders.filter((o: any) => !isRefundedOrder(o));
    const orderSpendAllTime = countedOrders.reduce((s: number, o: any) => s + Number(o.price || 0), 0);
    // Refunds tied to rejected/cancelled orders are already excluded above, so only
    // subtract refunds that belong to orders still counted in the spend total.
    const countedIds = new Set(countedOrders.map((o: any) => o.id));
    const refundAgainstCounted =
      Object.entries(refundByOrder).reduce((s, [id, v]) => (countedIds.has(id) ? s + v : s), 0) + refundNoOrder;
    const orderBalance = Math.max(0, orderSpendAllTime - refundAgainstCounted);


    // ==== Rankings — all use filtered range where relevant ====
    // Most ordered task (service_name)
    const taskCounts: Record<string, number> = {};
    for (const o of ordersR.filter(notRejected)) taskCounts[o.service_name] = (taskCounts[o.service_name] ?? 0) + 1;
    const mostOrderedTasks = Object.entries(taskCounts).sort((a,b) => b[1]-a[1]).map(([name, count]) => ({ name, count }));

    // Most ordered category
    const catCounts: Record<string, number> = {};
    for (const o of ordersR.filter(notRejected)) if (o.category) catCounts[o.category] = (catCounts[o.category] ?? 0) + 1;
    const mostOrderedCategories = Object.entries(catCounts).sort((a,b) => a[0].localeCompare(b[0])).map(([name, count]) => ({ name, count }));

    // Task with most revisions (by service_name)
    const revByTask: Record<string, number> = {};
    for (const o of ordersR) revByTask[o.service_name] = (revByTask[o.service_name] ?? 0) + Number(o.revision_count || 0);
    const tasksWithMostRevisions = Object.entries(revByTask).filter(([,c]) => c > 0).sort((a,b) => b[1]-a[1]).map(([name, count]) => ({ name, count }));

    // Users indexed
    const userById: Record<string, any> = {};
    for (const u of allUsers) userById[u.id] = u;
    const userLabel = (id: string) => {
      const u = userById[id];
      if (!u) return "Unknown";
      const n = `${u.first_name ?? ""} ${u.last_name ?? ""}`.trim();
      return n || u.email || "Unknown";
    };

    // Customers by orders + spending
    const ordersByUser: Record<string, number> = {};
    const spendByUser: Record<string, number> = {};
    for (const o of ordersR.filter(notRejected)) {
      ordersByUser[o.user_id] = (ordersByUser[o.user_id] ?? 0) + 1;
      spendByUser[o.user_id] = (spendByUser[o.user_id] ?? 0) + Number(o.price || 0);
    }
    const customersByOrders = Object.entries(ordersByUser).sort((a,b) => b[1]-a[1]).map(([id, count]) => ({ id, name: userLabel(id), count }));
    const customersBySpend = Object.entries(spendByUser).sort((a,b) => b[1]-a[1]).map(([id, total]) => ({ id, name: userLabel(id), total }));

    // Largest / least orders by price
    const ordersByPrice = ordersR.filter(notRejected).slice().sort((a: any, b: any) => Number(b.price) - Number(a.price));
    const largestOrders = ordersByPrice.slice(0, 20).map((o: any) => ({ id: o.id, name: o.service_name, price: Number(o.price), user: userLabel(o.user_id) }));
    const leastOrders = ordersByPrice.slice().reverse().slice(0, 20).map((o: any) => ({ id: o.id, name: o.service_name, price: Number(o.price), user: userLabel(o.user_id) }));

    // Payment gateways from wallet deposit descriptions ("Deposit via X")
    const gatewayCounts: Record<string, number> = {};
    for (const t of txsR.filter((x: any) => x.type === "deposit")) {
      const m = /Deposit via\s+(.+?)$/i.exec((t.description ?? "").trim());
      const g = m ? m[1] : "Unknown";
      gatewayCounts[g] = (gatewayCounts[g] ?? 0) + 1;
    }
    const paymentGateways = Object.entries(gatewayCounts).sort((a,b) => b[1]-a[1]).map(([name, count]) => ({ name, count }));

    // Growth analytics
    const inMonth = (arr: any[], start: Date, end: Date) => arr.filter((x: any) => {
      const t = new Date(x.created_at).getTime();
      return t >= start.getTime() && t <= end.getTime();
    });
    const monthEnd = new Date(); monthEnd.setHours(23,59,59,999);
    const thisMonthUsers = inMonth(allUsers, startMonth, monthEnd).length;
    const prevMonthUsers = inMonth(allUsers, prevMonthStart, prevMonthEnd).length;
    const thisMonthOrders = inMonth(allOrders.filter(notRejected), startMonth, monthEnd);
    const prevMonthOrders = inMonth(allOrders.filter(notRejected), prevMonthStart, prevMonthEnd);
    const thisMonthRevenue = thisMonthOrders.reduce((s: number, o: any) => s + Number(o.price || 0), 0);
    const prevMonthRevenue = prevMonthOrders.reduce((s: number, o: any) => s + Number(o.price || 0), 0);
    const thisMonthServices = new Set(thisMonthOrders.map((o: any) => o.service_id)).size;
    const prevMonthServices = new Set(prevMonthOrders.map((o: any) => o.service_id)).size;
    const pct = (cur: number, prev: number) => prev === 0 ? (cur > 0 ? 100 : 0) : ((cur - prev) / prev) * 100;

    // Returning customer growth: customers with >1 order this month vs prev
    const uniqUserOrderCountInRange = (start: Date, end: Date) => {
      const c: Record<string, number> = {};
      for (const o of inMonth(allOrders.filter(notRejected), start, end)) c[o.user_id] = (c[o.user_id] ?? 0) + 1;
      return Object.values(c).filter((n) => n > 1).length;
    };
    const returningThis = uniqUserOrderCountInRange(startMonth, monthEnd);
    const returningPrev = uniqUserOrderCountInRange(prevMonthStart, prevMonthEnd);

    // Leaderboards (top 10)
    const topServiceRevenue: Record<string, number> = {};
    const topServiceCount: Record<string, number> = {};
    for (const o of allOrders.filter(notRejected)) {
      topServiceCount[o.service_name] = (topServiceCount[o.service_name] ?? 0) + 1;
      topServiceRevenue[o.service_name] = (topServiceRevenue[o.service_name] ?? 0) + Number(o.price || 0);
    }
    const top10Services = Object.entries(topServiceCount).sort((a,b) => b[1]-a[1]).slice(0,10).map(([name, count]) => ({ name, count }));
    const top10ServicesRevenue = Object.entries(topServiceRevenue).sort((a,b) => b[1]-a[1]).slice(0,10).map(([name, total]) => ({ name, total }));

    // Top 10 countries
    const countryCounts: Record<string, number> = {};
    for (const u of allUsers) if (u.country) countryCounts[u.country] = (countryCounts[u.country] ?? 0) + 1;
    const top10Countries = Object.entries(countryCounts).sort((a,b) => b[1]-a[1]).slice(0,10).map(([name, count]) => ({ name, count }));

    return {
      // Existing keys (for compatibility with any other consumer)
      todayCount: allOrders.filter((o: any) => new Date(o.created_at) >= today && notRejected(o)).length,
      orderCount: ordersR.filter(notRejected).length,
      inProgress: allOrders.filter((o: any) => o.status === "in_progress").length,
      completed: allOrders.filter((o: any) => o.status === "completed").length,
      pendingRev: revisionRequestsCount,
      revenue: ordersR.filter(notRejected).reduce((s: number, o: any) => s + Number(o.price || 0), 0),
      deposits: depositsAllTime,
      depositsAllTime,
      depositsInRange,
      walletBalanceTotal,
      orderBalance,
      userCount: usersR.length,
      totalUsers: allUsers.length,

      // Overview counts (all-time)
      overview: {
        revisionRequests: revisionRequestsCount,
        cancelled: cancelledCount,
        pending: pendingCount,
        rejected: rejectedCount,
        overdue: overdueCount,
        totalFilesUploaded: totalFiles,
        completedToday: completedBy(today, endOfToday),
        completedThisWeek: completedBy(startWeek),
        completedThisMonth: completedBy(startMonth),
        refundTotal,
      },

      // Rankings (filtered by range)
      mostOrderedTasks,
      mostOrderedCategories,
      tasksWithMostRevisions,
      customersByOrders,
      customersBySpend,
      largestOrders,
      leastOrders,
      paymentGateways,

      // Growth (month over month). "Monthly" is the average of the component
      // MoM changes (customers, revenue, orders) — a single composite indicator
      // rather than the previous nonsensical sum of counts and dollars.
      growth: (() => {
        const c = pct(thisMonthUsers, prevMonthUsers);
        const r = pct(thisMonthRevenue, prevMonthRevenue);
        const o = pct(thisMonthOrders.length, prevMonthOrders.length);
        return {
          monthly: (c + r + o) / 3,
          customers: c,
          revenue: r,
          orders: o,
          services: pct(thisMonthServices, prevMonthServices),
          returning: pct(returningThis, returningPrev),
        };
      })(),

      // Leaderboards (all-time)
      top10CustomersByOrders: Object.entries(
        allOrders.filter(notRejected).reduce((acc: Record<string, number>, o: any) => { acc[o.user_id] = (acc[o.user_id] ?? 0) + 1; return acc; }, {})
      ).sort((a,b) => (b[1] as number) - (a[1] as number)).slice(0,10).map(([id, count]) => ({ id, name: userLabel(id), count: count as number })),
      top10CustomersBySpend: Object.entries(
        allOrders.filter(notRejected).reduce((acc: Record<string, number>, o: any) => { acc[o.user_id] = (acc[o.user_id] ?? 0) + Number(o.price || 0); return acc; }, {})
      ).sort((a,b) => (b[1] as number) - (a[1] as number)).slice(0,10).map(([id, total]) => ({ id, name: userLabel(id), total: total as number })),
      top10Services,
      top10ServicesRevenue,
      top10Countries,
      top10PaymentMethods: Object.entries(
        allTxs.filter((t: any) => t.type === "deposit").reduce((acc: Record<string, number>, t: any) => {
          const m = /Deposit via\s+(.+?)$/i.exec((t.description ?? "").trim());
          const g = m ? m[1] : "Unknown";
          acc[g] = (acc[g] ?? 0) + 1;
          return acc;
        }, {})
      ).sort((a,b) => (b[1] as number) - (a[1] as number)).slice(0,10).map(([name, count]) => ({ name, count: count as number })),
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
    await assertAdmin(context.supabase, context.userId);
    async function safe(qb: any): Promise<any[]> {
      try { const { data } = await qb; return data ?? []; } catch { return []; }
    }
    const [orders, tickets, msgs, replies] = await Promise.all([
      safe(context.supabase.from("orders").select("id,order_code,service_name,title,status,created_at,user_id,updated_at,extended_at").order("created_at", { ascending: false }).limit(100)),
      safe(context.supabase.from("support_tickets").select("id,subject,body,status,created_at,updated_at,user_id").order("updated_at", { ascending: false }).limit(100)),
      safe(context.supabase.from("messages").select("id,order_id,body,created_at,sender_id,is_admin").eq("is_admin", false).order("created_at", { ascending: false }).limit(100)),
      safe(context.supabase.from("support_replies").select("id,ticket_id,body,created_at,author_id,from_admin").eq("from_admin", false).order("created_at", { ascending: false }).limit(100)),
    ]);
    const notifications: any[] = [];
    const securityAlerts = await safe((context.supabase as any).from("security_alerts").select("id,kind,priority,title,body,user_id,ip,created_at,resolved_at").is("resolved_at", null).order("created_at", { ascending: false }).limit(100));
    for (const alert of securityAlerts) notifications.push({
      key: `security-${alert.id}`,
      kind: "security",
      title: alert.title,
      body: alert.body,
      at: alert.created_at,
      href: "/admin/security",
      status: alert.priority,
    });
    for (const o of orders) {
      const heading = o.title || o.service_name;
      notifications.push({ key: `order-new-${o.id}`, kind: "new_order", title: `New order · ${o.order_code}`, body: heading, at: o.created_at, href: `/admin/orders/${o.id}`, status: o.status });
      if (o.status === "revision_requested") notifications.push({ key: `order-rev-${o.id}-${o.updated_at}`, kind: "revision", title: `Revision requested · ${o.order_code}`, body: heading, at: o.updated_at, href: `/admin/orders/${o.id}`, status: o.status });
      if (o.extended_at) notifications.push({ key: `order-extended-${o.id}-${o.extended_at}`, kind: "extended", title: `Order extended: ${o.order_code}`, body: heading, at: o.extended_at, href: `/admin/orders/${o.id}`, status: "extended" });
    }
    for (const t of tickets) notifications.push({ key: `ticket-${t.id}`, kind: "support", title: `Support: ${t.subject}`, body: t.body?.slice(0, 140) ?? "", at: t.updated_at ?? t.created_at, href: `/admin/support` });
    for (const r of replies) notifications.push({ key: `reply-${r.id}`, kind: "bug_report", title: "Ticket reply from user", body: r.body?.slice(0, 140) ?? "", at: r.created_at, href: `/admin/support` });
    for (const m of msgs) notifications.push({ key: `msg-${m.id}`, kind: "order_message", title: "Order message from user", body: m.body?.slice(0, 140) ?? "", at: m.created_at, href: `/admin/orders/${m.order_id}` });
    const taskReviews = await safe((context.supabase as any).from("task_reviews").select("id, user_id, body, created_at").order("created_at", { ascending: false }).limit(100));
    for (const r of taskReviews) notifications.push({
      key: `task-review-${r.id}`,
      kind: "task_review",
      title: "New task review",
      body: String(r.body ?? "").slice(0, 140),
      at: r.created_at,
      href: "/admin/support",
      search: { review: r.user_id },
    });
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

export const adminRenameCategory = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ from: z.string().trim().min(1).max(80), to: z.string().trim().min(1).max(80) }).parse(i))
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId);
    if (data.from === data.to) return { ok: true, updated: 0 };
    const { data: rows, error } = await context.supabase
      .from("services").update({ category: data.to }).eq("category", data.from).select("id");
    if (error) throw new Error(error.message);
    return { ok: true, updated: rows?.length ?? 0 };
  });
export const getMyAdminRole = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data: isAdmin } = await context.supabase
      .from("user_roles")
      .select("id")
      .eq("user_id", context.userId)
      .eq("role", "admin" as any)
      .maybeSingle();
    return { role: isAdmin ? "admin" as const : null };
  });
