import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

async function assertAdmin(supabase: any, userId: string) {
  const { data } = await supabase.rpc("has_role", { _user_id: userId, _role: "admin" });
  if (!data) throw new Error("Forbidden");
}

export const listPublicReviews = createServerFn({ method: "GET" }).handler(async () => {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data } = await supabaseAdmin
    .from("public_reviews" as any)
    .select("id, author_name, rating, body, created_at")
    .order("created_at", { ascending: false })
    .limit(24);
  return data ?? [];
});

export const submitMyReview = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) =>
    z.object({ rating: z.number().int().min(1).max(5), body: z.string().trim().min(10).max(2000) }).parse(i),
  )
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin.from("support_tickets" as any).insert({
      user_id: context.userId,
      subject: "Feedback: Customer review",
      body: `Stars: ${data.rating}/5\n\nFeedback:\n${data.body}`,
      status: "open",
    } as any);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const adminShareTicket = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) =>
    z.object({ ticketId: z.string().uuid(), share: z.boolean() }).parse(i),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: ticket } = await supabaseAdmin
      .from("support_tickets" as any)
      .select("id, user_id, body")
      .eq("id", data.ticketId)
      .maybeSingle();
    if (!ticket) throw new Error("Ticket not found");

    if (!data.share) {
      await supabaseAdmin.from("public_reviews" as any).delete().eq("ticket_id", data.ticketId);
      return { ok: true };
    }

    // Strip to only rating + feedback body — omit survey answers.
    const bodyStr = String((ticket as any).body ?? "");
    const m = /Stars:\s*(\d)\s*\/\s*5/i.exec(bodyStr);
    const rating = m ? Number(m[1]) : null;
    const fbMatch = /Feedback:\s*\n?([\s\S]*)$/i.exec(bodyStr);
    const feedbackBody = (fbMatch ? fbMatch[1] : bodyStr).trim();

    // Derive display name from profile
    const { data: prof } = await supabaseAdmin
      .from("profiles")
      .select("first_name, last_name")
      .eq("id", (ticket as any).user_id)
      .maybeSingle();
    const nm = prof ? `${(prof as any).first_name ?? ""} ${(prof as any).last_name ?? ""}`.trim() : "";
    const initial = nm ? `${nm.split(" ")[0]} ${(nm.split(" ")[1] ?? "").charAt(0)}.`.trim() : "Customer";

    await supabaseAdmin
      .from("public_reviews" as any)
      .upsert(
        { ticket_id: data.ticketId, author_name: initial, rating, body: feedbackBody } as any,
        { onConflict: "ticket_id" },
      );
    return { ok: true };
  });

export const adminListSharedTicketIds = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context.supabase, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data } = await supabaseAdmin.from("public_reviews" as any).select("ticket_id");
    return ((data ?? []) as any[]).map((r) => r.ticket_id).filter(Boolean);
  });
