import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { createClient } from "@supabase/supabase-js";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

async function verifyPassword(email: string, password: string) {
  const url = process.env.SUPABASE_URL!;
  const key = process.env.SUPABASE_PUBLISHABLE_KEY!;
  const c = createClient(url, key, { auth: { storage: undefined, persistSession: false, autoRefreshToken: false } });
  const { data, error } = await c.auth.signInWithPassword({ email, password });
  if (error || !data?.user) throw new Error("Incorrect password");
}


const UpdateProfileInput = z.object({
  first_name: z.string().trim().max(100).nullable().optional(),
  last_name: z.string().trim().max(100).nullable().optional(),
  country: z.string().trim().max(100).nullable().optional(),
  phone: z.string().trim().max(40).nullable().optional(),
});

/**
 * Sets personal details ONCE at signup. Fields that already have a value
 * cannot be changed afterwards — they become permanent.
 */
export const updateMyProfile = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => UpdateProfileInput.parse(input))
  .handler(async ({ data, context }) => {
    const { userId } = context;
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    const { data: existing } = await supabaseAdmin
      .from("profiles")
      .select("id, first_name, last_name, country, phone")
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

    // Only allow setting fields that are currently empty; keep existing values otherwise.
    const patch: Record<string, string | null> = {};
    const e = existing as any;
    if (!e.first_name && data.first_name) patch.first_name = data.first_name;
    if (!e.last_name && data.last_name) patch.last_name = data.last_name;
    if (!e.country && data.country) patch.country = data.country;
    if (!e.phone && data.phone) patch.phone = data.phone;

    if (Object.keys(patch).length === 0) return { ok: true };

    const { error } = await supabaseAdmin.from("profiles").update(patch as any).eq("id", userId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

const PreferencesInput = z.object({
  language: z.string().trim().min(1).max(80).optional(),
  theme: z.enum(["light", "dark"]).optional(),
});

export const updateMyPreferences = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => PreferencesInput.parse(i))
  .handler(async ({ data, context }) => {
    const { userId } = context;
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const patch: Record<string, string> = {};
    if (data.language) patch.language = data.language;
    if (data.theme) patch.theme = data.theme;
    if (Object.keys(patch).length === 0) return { ok: true };
    const { error } = await supabaseAdmin.from("profiles").update(patch as any).eq("id", userId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });
