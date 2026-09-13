import { serviceQuantity, serviceDays, serviceSizeError, sourceFor } from "@/lib/service-rules";
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { computePrice, addBusinessDays } from "@/lib/pricing";
import { deliveryDaysFor, maxSizeError } from "@/lib/delivery";

const REVISION_PRICE = 5;
const FREE_REVISIONS = 1;
const MAX_REVISIONS = 3;
const REVISION_WINDOW_DAYS = 7;
const ADMIN_INBOX = "thehoneywriter1@gmail.com";

async function notifyAdmin(subject: string, html: string) {
  const key = process.env.RESEND_API_KEY;
  if (!key) return;
  try {
    await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: "Submit Tasks <orders@resend.dev>",
        to: [ADMIN_INBOX],
        subject,
        html,
      }),
    });
  } catch { /* non-blocking */ }
}

const AttachmentSchema = z.object({
  durationMinutes: z.number().positive().optional(),
  pageCount: z.number().int().positive().optional(),
  field: z.string().min(1).max(40),
  path: z.string().min(1).max(500),
  name: z.string().min(1).max(300),
  size: z.number().nonnegative(),
  mime: z.string().max(200).optional().default(""),
});

const CreateOrderInput = z.object({
  serviceId: z.string().uuid(),
  title: z.string().trim().min(1).max(200),
  brief: z.string().trim().max(5000).optional().default(""),
  inputText: z.string().max(200000).optional().default(""),
  length: z.number().nonnegative().optional(),
  quantity: z.number().nonnegative(),
  extras: z.record(z.string(), z.string()).optional(),
  attachments: z.array(AttachmentSchema).max(20).optional().default([]),
  couponCode: z.string().trim().max(60).optional().nullable(),
});

export const createOrder = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => CreateOrderInput.parse(input))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { assertActiveUser } = await import("@/lib/admin.functions");
    await assertActiveUser(supabase, userId);
    const { assertOrdersOpen } = await import("@/lib/settings.functions");

    const { data: service, error: sErr } = await supabase
      .from("services")
      .select("*")
      .eq("id", data.serviceId)
      .eq("active", true)
      .maybeSingle();
    if (sErr || !service) throw new Error("Service unavailable");

    await assertOrdersOpen(supabase, service.id);



    const quantity = serviceQuantity(service, data);
    if (!(quantity > 0)) throw new Error("Complete the pricing field before submitting");
    for (const field of service.required_fields ?? []) {
      if (field.endsWith("_upload") && !data.attachments.some(a => a.field === field)) throw new Error("Required upload missing");
    }
    const subtotal = computePrice(service.pricing_model as any, Number(service.unit_price), quantity);
    if (subtotal <= 0) throw new Error("Order price must be greater than zero");

    // Coupon
    let couponId: string | null = null;
    let couponCode: string | null = null;
    let discount = 0;
    if (data.couponCode && data.couponCode.trim()) {
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      const { evaluateCoupon } = await import("@/lib/coupons.functions");
      const r = await evaluateCoupon(supabaseAdmin, {
        code: data.couponCode.trim(),
        userId,
        serviceId: service.id,
        subtotal,
      });
      couponId = r.coupon.id;
      couponCode = r.coupon.code;
      discount = r.discount;
    }

    // Tax
    const { data: settingRows } = await supabase
      .from("app_settings")
      .select("value")
      .eq("key", "tax_config")
      .maybeSingle();
    const tax = (settingRows as any)?.value ?? null;
    let taxAmount = 0;
    if (tax && tax.enabled) {
      const rate = Number(tax.rate || 0);
      const appliesAll = tax.applies_to_all_services !== false;
      const inServices = appliesAll || (Array.isArray(tax.service_ids) && tax.service_ids.includes(service.id));
      const countries: string[] | null = Array.isArray(tax.countries) ? tax.countries : null;
      let countryOk = true;
      if (countries && countries.length > 0 && !countries.includes("__all__")) {
        const { data: profRow } = await supabase.from("profiles").select("country").eq("id", userId).maybeSingle();
        countryOk = !!profRow?.country && countries.includes(profRow.country as any);
      }
      if (inServices && countryOk && rate > 0) {
        taxAmount = Math.round(((subtotal - discount) * rate) / 100 * 100) / 100;
      }
    }

    const price = Math.max(0, Math.round((subtotal - discount + taxAmount) * 100) / 100);

    const { data: profile, error: pErr } = await supabase
      .from("profiles")
      .select("wallet_balance")
      .eq("id", userId)
      .maybeSingle();
    if (pErr || !profile) throw new Error("Profile not found");
    const balance = Number(profile.wallet_balance);
    if (balance < price) throw new Error("Insufficient wallet balance");

    const sizeError = serviceSizeError(service, quantity);
    if (sizeError) throw new Error(sizeError);
    const deliveryDays = serviceDays(service, quantity);
    const expected = addBusinessDays(new Date(), deliveryDays);
    const { data: order, error: oErr } = await supabase
      .from("orders")
      .insert({
        order_code: "",
        user_id: userId,
        service_id: service.id,
        service_name: service.name,
        category: service.category,
        pricing_model: service.pricing_model,
        unit_price: service.unit_price,
        quantity: quantity,
        price,
        subtotal,
        discount_amount: discount,
        tax_amount: taxAmount,
        coupon_id: couponId,
        coupon_code: couponCode,
        delivery_days: deliveryDays,
        expected_delivery: expected.toISOString(),
        title: data.title,
        brief: data.brief,
        input_text: data.inputText,
        attachments: data.attachments,
        status: "ordered",
      } as any)
      .select("*")
      .single();
    if (oErr || !order) throw new Error(oErr?.message || "Could not create order");

    if (couponId) {
      await supabase.from("coupon_redemptions" as any).insert({
        coupon_id: couponId,
        user_id: userId,
        order_id: order.id,
        amount_discount: discount,
      } as any);
    }

    const newBalance = Math.round((balance - price) * 100) / 100;
    const { error: uErr } = await supabase
      .from("profiles")
      .update({ wallet_balance: newBalance })
      .eq("id", userId);
    if (uErr) throw new Error(uErr.message);

    await supabase.from("wallet_transactions").insert({
      user_id: userId,
      amount: -price,
      type: "payment",
      description: `Payment for ${service.name}, order ${order.order_code}`,
      order_id: order.id,
      balance_after: newBalance,
    });

    await supabase.from("user_messages").insert({
      user_id: userId,
      subject: `Receipt · ${order.order_code}`,
      body:
        `Payment successful.\n\n` +
        `Order ID: #${order.order_code}\n` +
        `Service: ${service.name}\n` +
        `Title: ${data.title}\n` +
        `Quantity: ${Number(quantity).toLocaleString()}\n` +
        `Total paid: $${price.toFixed(2)}\n` +
        `Expected delivery: ${expected.toLocaleString()}\n\n` +
        `Tap "Download receipt" below to save a PDF copy.`,
      category: "Receipt",
      color: "#16a34a",
      cta_label: "View order",
      cta_href: `/orders/${order.id}`,
    });

    await notifyAdmin(
      `[New order] ${order.order_code} · ${service.name}`,
      `<p><strong>Order:</strong> ${order.order_code}</p>
       <p><strong>Service:</strong> ${service.name} (${service.category})</p>
       <p><strong>Customer:</strong> ${userId}</p>
       <p><strong>Title:</strong> ${data.title}</p>
       <p><strong>Total:</strong> $${price.toFixed(2)}</p>
       <p><strong>Delivery:</strong> ${expected.toLocaleString()}</p>
       <hr/><p>${(data.brief || "").replace(/\n/g, "<br/>")}</p>`,
    );

    return { orderId: order.id, orderCode: order.order_code };
  });

const AddFundsInput = z.object({
  amount: z.number().min(5).max(7000),
  method: z.string().min(1).max(50),
});

export const addFunds = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => AddFundsInput.parse(input))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { assertActiveUser } = await import("@/lib/admin.functions");
    await assertActiveUser(supabase, userId);

    // Wire real Paddle/Stripe/PayPal/Paystack/Moniepoint/Flutterwave here.
    let { data: profile, error: pErr } = await supabase
      .from("profiles")
      .select("wallet_balance, user_code, first_name, last_name, email")
      .eq("id", userId)
      .maybeSingle();
    if (pErr) throw new Error(pErr.message);
    if (!profile) {
      const userCode = `U${Date.now().toString(36).toUpperCase()}${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
      const { data: created, error: cErr } = await supabase
        .from("profiles")
        .insert({ id: userId, wallet_balance: 0, user_code: userCode })
        .select("wallet_balance, user_code, first_name, last_name, email")
        .single();
      if (cErr) throw new Error(cErr.message);
      profile = created;
    }
    const newBalance = Math.round((Number(profile.wallet_balance) + data.amount) * 100) / 100;
    const { error: uErr } = await supabase
      .from("profiles")
      .update({ wallet_balance: newBalance })
      .eq("id", userId);
    if (uErr) throw new Error(uErr.message);

    const fundingId = `FND-${Date.now().toString(36).toUpperCase()}${Math.random().toString(36).slice(2, 5).toUpperCase()}`;
    await supabase.from("wallet_transactions").insert({
      user_id: userId,
      amount: data.amount,
      type: "deposit",
      description: `Deposit via ${data.method}, funding ID ${fundingId}`,
      balance_after: newBalance,
    });

    const fullName = `${profile.first_name ?? ""} ${profile.last_name ?? ""}`.trim();
    await supabase.from("user_messages").insert({
      user_id: userId,
      subject: "Wallet Funded Successfully",
      body:
        `Your wallet has been funded successfully.\n\n` +
        `Funding ID: ${fundingId}\n` +
        `Amount funded: $${data.amount.toFixed(2)}\n` +
        `Payment method: ${data.method}\n` +
        `Wallet ID: ${profile.user_code ?? "N/A"}\n` +
        `Account name: ${fullName || "N/A"}\n` +
        `Email: ${profile.email ?? "N/A"}\n` +
        `New wallet balance: $${newBalance.toFixed(2)}\n\n` +
        `Tap "Download receipt" below to save a PDF copy.`,
      category: "Wallet Receipt",
      color: "#16a34a",
      cta_label: "Open wallet",
      cta_href: "/wallet",
    });

    return { balance: newBalance };
  });


const RevisionFile = z.object({ name: z.string(), path: z.string(), size: z.number().optional(), mime: z.string().optional() });
const RequestRevisionInput = z.object({
  orderId: z.string().uuid(),
  notes: z.string().trim().min(10).max(2000),
  attachments: z.array(RevisionFile).optional(),
});

export const requestRevision = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => RequestRevisionInput.parse(input))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { data: order, error: oErr } = await supabase
      .from("orders")
      .select("*")
      .eq("id", data.orderId)
      .eq("user_id", userId)
      .maybeSingle();
    if (oErr || !order) throw new Error("Order not found");
    if (order.status !== "completed") throw new Error("Only completed orders can be revised");
    const used = order.revision_count ?? 0;
    if (used >= MAX_REVISIONS) throw new Error(`You have used all ${MAX_REVISIONS} allowed revisions on this order.`);

    // Revisions close 7 days after the most recent delivery, free or paid.
    const deliveredAt = (order as any).completed_at ?? (order as any).updated_at;
    if (deliveredAt && Date.now() - new Date(deliveredAt).getTime() > REVISION_WINDOW_DAYS * 86400000) {
      throw new Error(`Revisions can no longer be requested. The ${REVISION_WINDOW_DAYS} day revision window for this task has closed.`);
    }

    const isFree = used < FREE_REVISIONS;
    const fee = isFree ? 0 : REVISION_PRICE;

    let newBalance: number | null = null;
    if (fee > 0) {
      const { data: profile } = await supabase
        .from("profiles").select("wallet_balance").eq("id", userId).maybeSingle();
      const balance = Number(profile?.wallet_balance ?? 0);
      if (balance < fee) throw new Error(`Insufficient wallet balance for the $${fee} revision fee`);
      newBalance = Math.round((balance - fee) * 100) / 100;
      await supabase.from("profiles").update({ wallet_balance: newBalance }).eq("id", userId);
      await supabase.from("wallet_transactions").insert({
        user_id: userId, amount: -fee, type: "revision_payment",
        description: `Revision fee for ${order.order_code}`, order_id: order.id, balance_after: newBalance,
      });
    }
    await supabase.from("revisions").insert({
      order_id: order.id,
      user_id: userId,
      notes: data.notes,
      attachments: (data.attachments ?? []) as any,
    } as any);
    await supabase.from("orders").update({
      status: "revision_requested",
      revision_count: used + 1,
    }).eq("id", order.id);
    return { ok: true, charged: fee, free: isFree };
  });

const SendMessageInput = z.object({
  orderId: z.string().uuid(),
  body: z.string().trim().min(1).max(2000),
});
export const sendMessage = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => SendMessageInput.parse(input))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { data: isAdmin } = await supabase
      .from("user_roles")
      .select("id")
      .eq("user_id", userId)
      .eq("role", "admin" as any)
      .maybeSingle();
    const { error } = await supabase.from("messages").insert({
      order_id: data.orderId, sender_id: userId, body: data.body, is_admin: !!isAdmin,
    });
    if (error) throw new Error(error.message);
    return { ok: true };
  });

// ============ Overdue handling (user-side) ============

const OrderIdInput = z.object({ orderId: z.string().uuid() });

export const extendOrderDelivery = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => OrderIdInput.parse(i))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { data: order } = await supabase.from("orders").select("*").eq("id", data.orderId).eq("user_id", userId).maybeSingle();
    if (!order) throw new Error("Order not found");
    if (["completed","rejected","cancelled"].includes(order.status as string)) throw new Error("Order is closed");
    if (new Date(order.expected_delivery).getTime() > Date.now()) throw new Error("This order is not overdue yet");
    const extendedAt = new Date().toISOString();
    const next = new Date(Date.now() + 48 * 60 * 60 * 1000).toISOString();
    const history = Array.isArray((order as any).extensions) ? ((order as any).extensions as any[]) : [];
    const { error } = await supabase.from("orders").update({
      expected_delivery: next,
      extended_at: extendedAt,
      extensions: [...history, { at: extendedAt, until: next }],
      overdue_notified_at: null,
      updated_at: extendedAt,
    } as any).eq("id", order.id);
    if (error) throw new Error(error.message);
    return { ok: true, expected_delivery: next };
  });

export const cancelOrderRefund = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => OrderIdInput.parse(i))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { data: order } = await supabase.from("orders").select("*").eq("id", data.orderId).eq("user_id", userId).maybeSingle();
    if (!order) throw new Error("Order not found");
    if (["completed","rejected","cancelled"].includes(order.status as string)) throw new Error("Order is closed");

    const price = Number(order.price || 0);
    const { data: profile } = await supabase.from("profiles").select("wallet_balance").eq("id", userId).maybeSingle();
    const newBalance = Math.round((Number(profile?.wallet_balance || 0) + price) * 100) / 100;
    await supabase.from("profiles").update({ wallet_balance: newBalance }).eq("id", userId);
    await supabase.from("wallet_transactions").insert({
      user_id: userId, amount: price, type: "refund",
      description: `Order cancelled (overdue): ${order.order_code}`,
      order_id: order.id, balance_after: newBalance,
    });
    const { error } = await supabase.from("orders").update({ status: "cancelled" as any }).eq("id", order.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const notifyOverdueIfNeeded = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => OrderIdInput.parse(i))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { data: order } = await supabase.from("orders").select("id, order_code, service_name, expected_delivery, status")
      .eq("id", data.orderId).eq("user_id", userId).maybeSingle();
    if (!order) return { ok: false };
    if (["completed","rejected","cancelled"].includes(order.status as string)) return { ok: false };
    if (new Date(order.expected_delivery).getTime() >= Date.now()) return { ok: false };
    const { data: existing } = await supabase.from("user_messages")
      .select("id").eq("user_id", userId).eq("category", "Delayed Submission")
      .ilike("subject", `%${order.order_code}%`).limit(1);
    if (existing && existing.length) return { ok: true, already: true };
    await supabase.from("user_messages").insert({
      user_id: userId,
      subject: `Delayed submission · ${order.order_code}`,
      body: `We're sorry, your order "${order.service_name}" is running past its expected delivery. Please choose to wait up to 48 more hours for delivery, or cancel and get a full refund to your wallet.`,
      category: "Delayed Submission",
      color: "#f97316",
      cta_label: "Take action",
      cta_href: `/orders#order-${order.id}`,
    });
    return { ok: true };
  });
