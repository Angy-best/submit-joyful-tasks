import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const UpdateProfileInput = z.object({
  first_name: z.string().trim().max(100).nullable().optional(),
  last_name: z.string().trim().max(100).nullable().optional(),
  country: z.string().trim().max(100).nullable().optional(),
  phone: z.string().trim().max(40).nullable().optional(),
});

export const updateMyProfile = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => UpdateProfileInput.parse(input))
  .handler(async ({ data, context }) => {
    const { userId } = context;
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    // Ensure a profile row exists (users created before the trigger, or edge cases).
    const { data: existing } = await supabaseAdmin
      .from("profiles")
      .select("id")
      .eq("id", userId)
      .maybeSingle();

    if (!existing) {
      const userCode = `USR-${Date.now().toString(36).toUpperCase()}`;
      const { error: iErr } = await supabaseAdmin.from("profiles").insert({
        id: userId,
        user_code: userCode,
        first_name: data.first_name ?? null,
        last_name: data.last_name ?? null,
        country: data.country ?? null,
        phone: data.phone ?? null,
      });
      if (iErr) throw new Error(iErr.message);
      return { ok: true };
    }

    const { error } = await supabaseAdmin
      .from("profiles")
      .update({
        first_name: data.first_name ?? null,
        last_name: data.last_name ?? null,
        country: data.country ?? null,
        phone: data.phone ?? null,
      })
      .eq("id", userId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });
