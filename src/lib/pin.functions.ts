import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { pbkdf2Sync, randomBytes } from "node:crypto";

function hashPin(pin: string): string {
  const salt = randomBytes(16).toString("hex");
  const hash = pbkdf2Sync(pin, salt, 100_000, 32, "sha256").toString("hex");
  return `${salt}$${hash}`;
}

function verifyPinHash(pin: string, stored: string): boolean {
  const [salt, hash] = stored.split("$");
  if (!salt || !hash) return false;
  const check = pbkdf2Sync(pin, salt, 100_000, 32, "sha256").toString("hex");
  return check === hash;
}

const PinInput = z.object({
  pin: z.string().regex(/^\d{4}$/),
  enabled: z.boolean().optional(),
});

export const setMyPin = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => PinInput.parse(i))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const patch: any = { pin_hash: hashPin(data.pin), pin_enabled: data.enabled ?? true };
    const { error } = await supabaseAdmin.from("profiles").update(patch).eq("id", context.userId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const disableMyPin = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ pin: z.string().regex(/^\d{4}$/) }).parse(i))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: p } = await supabaseAdmin.from("profiles").select("pin_hash").eq("id", context.userId).maybeSingle();
    const stored = (p as any)?.pin_hash;
    if (!stored || !verifyPinHash(data.pin, stored)) throw new Error("Incorrect PIN");
    const { error } = await supabaseAdmin.from("profiles").update({ pin_enabled: false, pin_hash: null } as any).eq("id", context.userId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const verifyMyPin = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ pin: z.string().regex(/^\d{4}$/) }).parse(i))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: p } = await supabaseAdmin.from("profiles").select("pin_hash, pin_enabled").eq("id", context.userId).maybeSingle();
    const row = p as any;
    if (!row?.pin_enabled || !row?.pin_hash) return { ok: true, skipped: true };
    if (!verifyPinHash(data.pin, row.pin_hash)) throw new Error("Incorrect PIN");
    return { ok: true };
  });

export const getMyPinStatus = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: p } = await supabaseAdmin.from("profiles").select("pin_enabled, pin_hash").eq("id", context.userId).maybeSingle();
    const row = p as any;
    return { enabled: !!row?.pin_enabled && !!row?.pin_hash };
  });
