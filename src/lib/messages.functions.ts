import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export const listInbox = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase
      .from("user_messages")
      .select("id, subject, body, category, color, admin_files, cta_label, cta_href, read_at, created_at")
      .eq("user_id", context.userId)
      .order("created_at", { ascending: false });
    if (error) throw new Error(error.message);
    return data ?? [];
  });

export const unreadCount = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { count, error } = await context.supabase
      .from("user_messages")
      .select("id", { count: "exact", head: true })
      .eq("user_id", context.userId)
      .is("read_at", null);
    if (error) throw new Error(error.message);
    return count ?? 0;
  });

/** Latest delivery notice, used for phone/browser push style alerts. */
export const latestDeliveryAlert = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase
      .from("user_messages")
      .select("id, category, created_at")
      .eq("user_id", context.userId)
      .in("category", ["Task Delivered", "Revision Delivered"])
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (error) throw new Error(error.message);
    return data ?? null;
  });

export const markInboxRead = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { ids?: string[] }) => input)
  .handler(async ({ data, context }) => {
    let query = context.supabase
      .from("user_messages")
      .update({ read_at: new Date().toISOString() })
      .eq("user_id", context.userId)
      .is("read_at", null);
    if (data.ids && data.ids.length > 0) query = query.in("id", data.ids);
    const { error } = await query;
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const deleteInboxMessage = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: { id: string }) => i)
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase
      .from("user_messages")
      .delete()
      .eq("user_id", context.userId)
      .eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const signInboxAttachment = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: { path: string }) => i)
  .handler(async ({ data, context }) => {
    // Verify the file path belongs to a message this user owns.
    const { data: rows } = await context.supabase
      .from("user_messages")
      .select("admin_files")
      .eq("user_id", context.userId);
    const allowed = (rows ?? []).some((r: any) =>
      Array.isArray(r.admin_files) && r.admin_files.some((f: any) => f.path === data.path),
    );
    if (!allowed) throw new Error("Not allowed");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: signed, error } = await supabaseAdmin.storage.from("order-uploads").createSignedUrl(data.path, 300, { download: true });
    if (error || !signed) throw new Error(error?.message ?? "Failed");
    return { url: signed.signedUrl };
  });

export const broadcastMessage = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: {
    subject?: string;
    body: string;
    cta_label?: string;
    cta_href?: string;
    category?: string;
    color?: string;
    target: "all" | "specific";
    user_ids?: string[];
    files?: { name: string; path: string; size?: number; mime?: string }[];
  }) => input)
  .handler(async ({ data, context }) => {
    const { data: isAdmin } = await context.supabase
      .from("user_roles")
      .select("id")
      .eq("user_id", context.userId)
      .eq("role", "admin" as any)
      .maybeSingle();
    if (!isAdmin) throw new Error("Forbidden");
    if (!data.body || data.body.trim().length < 1) throw new Error("Message body required");

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    let recipients: string[] = [];
    if (data.target === "all") {
      const { data: rows, error } = await supabaseAdmin.from("profiles").select("id");
      if (error) throw new Error(error.message);
      recipients = (rows ?? []).map((r: any) => r.id);
    } else {
      recipients = (data.user_ids ?? []).filter(Boolean);
    }
    if (recipients.length === 0) throw new Error("No recipients selected");

    const payload = recipients.map((uid) => ({
      user_id: uid,
      sender_id: context.userId,
      subject: data.subject?.trim() || null,
      body: data.body.trim(),
      category: data.category?.trim() || null,
      color: data.color?.trim() || null,
      cta_label: data.cta_label?.trim() || null,
      cta_href: data.cta_href?.trim() || null,
      admin_files: data.files ?? [],
    }));
    const { error: insErr } = await supabaseAdmin.from("user_messages").insert(payload);
    if (insErr) throw new Error(insErr.message);
    return { sent: recipients.length };
  });

export const listUsersForBroadcast = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data: isAdmin } = await context.supabase
      .from("user_roles")
      .select("id")
      .eq("user_id", context.userId)
      .eq("role", "admin" as any)
      .maybeSingle();
    if (!isAdmin) throw new Error("Forbidden");
    const { data, error } = await context.supabase
      .from("profiles")
      .select("id, user_code, first_name, last_name, email")
      .order("created_at", { ascending: false });
    if (error) throw new Error(error.message);
    return data ?? [];
  });
