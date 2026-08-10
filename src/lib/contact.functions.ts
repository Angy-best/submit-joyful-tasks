import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

const FileInput = z.object({
  name: z.string().trim().min(1).max(200),
  mime: z.string().max(200).optional(),
  // base64 encoded content, capped to keep the request small.
  data: z.string().max(9_000_000),
});

const ContactInput = z.object({
  name: z.string().trim().min(2).max(120),
  email: z.string().trim().email().max(255),
  phone: z.string().trim().max(40).optional().nullable(),
  category: z.string().trim().min(2).max(60),
  subject: z.string().trim().min(3).max(200),
  relatedOrder: z.string().trim().max(60).optional().nullable(),
  message: z.string().trim().min(10).max(5000),
  files: z.array(FileInput).max(5).optional(),
});

export const submitContactMessage = createServerFn({ method: "POST" })
  .inputValidator((i: unknown) => ContactInput.parse(i))
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    // Match the email to an existing account so support knows who is writing.
    const { data: profile } = await supabaseAdmin
      .from("profiles")
      .select("id, first_name, last_name, user_code")
      .ilike("email", data.email)
      .maybeSingle();

    const attachments: { name: string; path: string; size?: number; mime?: string }[] = [];
    for (const f of data.files ?? []) {
      try {
        const bytes = Uint8Array.from(atob(f.data), (c) => c.charCodeAt(0));
        const safe = f.name.replace(/[^\w.\-]+/g, "_");
        const path = `public-contact/${Date.now()}-${Math.random().toString(36).slice(2, 8)}-${safe}`;
        const { error } = await supabaseAdmin.storage
          .from("order-uploads")
          .upload(path, bytes, { contentType: f.mime || "application/octet-stream", upsert: false });
        if (error) continue;
        attachments.push({ name: f.name, path, size: bytes.length, mime: f.mime });
      } catch {
        // Skip files that cannot be decoded, the message still goes through.
      }
    }

    const registered = !!profile;
    const who = registered
      ? `Registered customer: ${[profile!.first_name, profile!.last_name].filter(Boolean).join(" ") || "account holder"} (${profile!.user_code})`
      : "Not a registered user";

    const body =
      `${who}\n` +
      `Name: ${data.name}\n` +
      `Email: ${data.email}\n` +
      (data.phone ? `Phone: ${data.phone}\n` : "") +
      (data.relatedOrder ? `Related order: ${data.relatedOrder}\n` : "") +
      `Category: ${data.category}\n\n` +
      data.message;

    const { data: row, error } = await supabaseAdmin
      .from("support_tickets" as any)
      .insert({
        user_id: registered ? profile!.id : null,
        subject: data.subject,
        body,
        attachments,
        category: "Outside Message",
        contact_name: data.name,
        contact_email: data.email,
        contact_phone: data.phone ?? null,
        related_order: data.relatedOrder ?? null,
        is_outside: true,
      } as any)
      .select("id")
      .single();
    if (error) throw new Error(error.message);

    return { ok: true as const, id: (row as any).id as string, registered };
  });
