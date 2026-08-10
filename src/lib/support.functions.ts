import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const SUPPORT_INBOX = "thehoneywriter1@gmail.com";

async function sendMail(subject: string, html: string) {
  const key = process.env.RESEND_API_KEY;
  if (!key) return; // silently skip until the email provider secret is configured
  try {
    await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: "Submit Tasks Support <support@resend.dev>",
        to: [SUPPORT_INBOX],
        subject,
        html,
      }),
    });
  } catch {
    // Non-blocking: ticket is stored even if the email transport fails.
  }
}

const AttachmentSchema = z.object({
  name: z.string(),
  path: z.string(),
  size: z.number().optional(),
  mime: z.string().optional(),
});

const CreateTicketInput = z.object({
  subject: z.string().trim().min(3).max(200),
  body: z.string().trim().min(10).max(5000),
  attachments: z.array(AttachmentSchema).optional(),
});

export const createSupportTicket = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => CreateTicketInput.parse(i))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { assertActiveUser } = await import("@/lib/admin.functions");
    await assertActiveUser(supabase, userId);
    const { data: row, error } = await (supabase as any)

      .from("support_tickets")
      .insert({ user_id: userId, subject: data.subject, body: data.body, attachments: data.attachments ?? [] })
      .select("id")
      .single();
    if (error) throw new Error(error.message);
    await sendMail(
      `[Support] ${data.subject}`,
      `<p><strong>User:</strong> ${userId}</p><p><strong>Subject:</strong> ${data.subject}</p><hr/><p>${data.body.replace(/\n/g, "<br/>")}</p>`,
    );
    return { id: row.id as string };
  });

export const listMyTickets = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    const { data, error } = await (supabase as any)
      .from("support_tickets")
      .select("id, subject, body, status, attachments, created_at, updated_at")
      .eq("user_id", userId)
      .order("updated_at", { ascending: false });
    if (error) throw new Error(error.message);
    return data ?? [];
  });

const TicketIdInput = z.object({ ticketId: z.string().uuid() });

export const getTicketThread = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => TicketIdInput.parse(i))
  .handler(async ({ data, context }) => {
    const { supabase } = context;
    const { data: ticket, error: tErr } = await (supabase as any)
      .from("support_tickets")
      .select("id, subject, body, status, user_id, attachments, created_at")
      .eq("id", data.ticketId)
      .maybeSingle();
    if (tErr) throw new Error(tErr.message);
    if (!ticket) throw new Error("Ticket not found");
    const { data: replies, error: rErr } = await (supabase as any)
      .from("support_replies")
      .select("id, body, from_admin, author_id, attachments, created_at")
      .eq("ticket_id", data.ticketId)
      .order("created_at", { ascending: true });
    if (rErr) throw new Error(rErr.message);
    return { ticket, replies: replies ?? [] };
  });

const ReplyInput = z.object({
  ticketId: z.string().uuid(),
  body: z.string().trim().min(1).max(5000),
  attachments: z.array(AttachmentSchema).optional(),
});

export const replyToTicket = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => ReplyInput.parse(i))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    // Determine if caller is admin.
    const { data: isAdmin } = await supabase
      .from("user_roles")
      .select("id")
      .eq("user_id", userId)
      .eq("role", "admin" as any)
      .maybeSingle();
    const fromAdmin = !!isAdmin;

    // Fetch ticket to authorize + get subject for email.
    const { data: ticket, error: tErr } = await supabaseAdmin
      .from("support_tickets" as any)
      .select("id, subject, user_id")
      .eq("id", data.ticketId)
      .maybeSingle();
    if (tErr || !ticket) throw new Error("Ticket not found");
    if (!fromAdmin && (ticket as any).user_id !== userId) throw new Error("Forbidden");

    const { error: iErr } = await supabaseAdmin.from("support_replies" as any).insert({
      ticket_id: data.ticketId,
      author_id: userId,
      from_admin: fromAdmin,
      body: data.body,
      attachments: data.attachments ?? [],
    });
    if (iErr) throw new Error(iErr.message);

    await supabaseAdmin
      .from("support_tickets" as any)
      .update({ status: fromAdmin ? "answered" : "open", updated_at: new Date().toISOString() })
      .eq("id", data.ticketId);

    // If admin replied, also drop a copy in the user's Messages inbox so they see it there.
    if (fromAdmin) {
      await supabaseAdmin.from("user_messages" as any).insert({
        user_id: (ticket as any).user_id,
        subject: `Reply · ${(ticket as any).subject}`,
        body: data.body,
        category: "Support",
        color: "#3b82f6",
        admin_files: data.attachments ?? [],
      });
    }

    await sendMail(
      `[Support reply] ${(ticket as any).subject}`,
      `<p><strong>${fromAdmin ? "Admin" : "User"} reply on ticket ${data.ticketId}</strong></p><hr/><p>${data.body.replace(/\n/g, "<br/>")}</p>`,
    );
    return { ok: true };
  });

// Admin
export const adminListTickets = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    const { data: isAdmin } = await supabase
      .from("user_roles")
      .select("id")
      .eq("user_id", userId)
      .eq("role", "admin" as any)
      .maybeSingle();
    if (!isAdmin) throw new Error("Forbidden");
    const { data, error } = await (supabase as any)
      .from("support_tickets")
      .select("id, subject, body, status, user_id, attachments, created_at, updated_at, category, contact_name, contact_email, contact_phone, related_order, is_outside")
      .order("updated_at", { ascending: false });
    if (error) throw new Error(error.message);
    return data ?? [];
  });

const SignInput = z.object({ ticketId: z.string().uuid(), path: z.string().min(1) });

export const signTicketAttachment = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => SignInput.parse(i))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    // RLS already restricts ticket visibility to its owner or an admin.
    const { data: ticket } = await (supabase as any)
      .from("support_tickets")
      .select("id, user_id, attachments")
      .eq("id", data.ticketId)
      .maybeSingle();
    if (!ticket) throw new Error("Not allowed");
    const { data: replies } = await (supabase as any)
      .from("support_replies")
      .select("attachments")
      .eq("ticket_id", data.ticketId);
    const pool: any[] = [
      ...(Array.isArray(ticket.attachments) ? ticket.attachments : []),
      ...((replies ?? []).flatMap((r: any) => (Array.isArray(r.attachments) ? r.attachments : []))),
    ];
    if (!pool.some((f) => f?.path === data.path)) throw new Error("Not allowed");
    void userId;
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: signed, error } = await supabaseAdmin.storage
      .from("order-uploads")
      .createSignedUrl(data.path, 300, { download: true });
    if (error || !signed) throw new Error(error?.message ?? "Could not sign");
    return { url: signed.signedUrl };
  });
