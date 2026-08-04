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

const PasswordInput = z.object({ password: z.string().min(1).max(200) });

export const deactivateMyAccount = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => PasswordInput.parse(i))
  .handler(async ({ data, context }) => {
    const email = (context.claims as any)?.email as string | undefined;
    if (!email) throw new Error("Email not found on session");
    await verifyPassword(email, data.password);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin.from("profiles").update({ status: "deactivated" } as any).eq("id", context.userId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const reactivateMyAccount = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => PasswordInput.parse(i))
  .handler(async ({ data, context }) => {
    const email = (context.claims as any)?.email as string | undefined;
    if (!email) throw new Error("Email not found on session");
    await verifyPassword(email, data.password);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: prof } = await supabaseAdmin.from("profiles").select("status").eq("id", context.userId).maybeSingle();
    if ((prof as any)?.status === "deleted") throw new Error("This account has been deleted");
    const { error } = await supabaseAdmin.from("profiles").update({ status: "active" } as any).eq("id", context.userId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const deleteMyAccount = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => PasswordInput.parse(i))
  .handler(async ({ data, context }) => {
    const email = (context.claims as any)?.email as string | undefined;
    if (!email) throw new Error("Email not found on session");
    await verifyPassword(email, data.password);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    // Mark profile as deleted (retain record so admin can still view details).
    const { error: pErr } = await supabaseAdmin.from("profiles").update({ status: "deleted" } as any).eq("id", context.userId);
    if (pErr) throw new Error(pErr.message);
    // Ban the auth user permanently so login is blocked forever.
    try {
      await (supabaseAdmin.auth as any).admin.updateUserById(context.userId, { ban_duration: "876000h" });
    } catch (e: any) {
      // Non-fatal for profile record, but surface if it fails.
      throw new Error(e?.message ?? "Could not block sign-in");
    }
    return { ok: true };
  });

/* ---------------- Contact detail changes (email, phone, country) --------------- */

function publicClient() {
  const url = process.env.SUPABASE_URL!;
  const key = process.env.SUPABASE_PUBLISHABLE_KEY!;
  return createClient(url, key, { auth: { storage: undefined, persistSession: false, autoRefreshToken: false } });
}

/** Sends a verification code to the account's registered email. */
export const sendContactChangeCode = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const email = (context.claims as any)?.email as string | undefined;
    if (!email) throw new Error("No registered email on this account");
    const { error } = await publicClient().auth.signInWithOtp({
      email,
      options: { shouldCreateUser: false },
    });
    if (error) throw new Error(error.message);
    return { ok: true, email };
  });

const ChangeContactInput = z.object({
  field: z.enum(["email", "phone", "country"]),
  value: z.string().trim().min(1).max(200),
  code: z.string().trim().min(4).max(10),
});

export const changeMyContactDetail = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => ChangeContactInput.parse(i))
  .handler(async ({ data, context }) => {
    const email = (context.claims as any)?.email as string | undefined;
    if (!email) throw new Error("No registered email on this account");

    const { error: vErr } = await publicClient().auth.verifyOtp({
      email,
      token: data.code,
      type: "email",
    });
    if (vErr) throw new Error("That code is not valid or has expired");

    if (data.field === "email" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.value)) {
      throw new Error("Enter a valid email address");
    }

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: prof } = await supabaseAdmin
      .from("profiles")
      .select("email, phone, country")
      .eq("id", context.userId)
      .maybeSingle();

    const oldValue = (prof as any)?.[data.field] ?? null;
    if (oldValue === data.value) return { ok: true };

    if (data.field === "email") {
      const { error: aErr } = await (supabaseAdmin.auth as any).admin.updateUserById(context.userId, {
        email: data.value,
        email_confirm: true,
      });
      if (aErr) throw new Error(aErr.message ?? "Could not update sign-in email");
    }

    const { error } = await supabaseAdmin
      .from("profiles")
      .update({ [data.field]: data.value } as any)
      .eq("id", context.userId);
    if (error) throw new Error(error.message);

    await supabaseAdmin.from("profile_change_history").insert({
      user_id: context.userId,
      field: data.field,
      old_value: oldValue,
      new_value: data.value,
    } as any);

    return { ok: true };
  });
