import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

async function assertAdmin(supabase: any, userId: string) {
  const { data } = await supabase.rpc("has_role", { _user_id: userId, _role: "admin" });
  if (!data) throw new Error("Forbidden");
}

function genCode() {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let s = "";
  for (let i = 0; i < 10; i++) s += alphabet[Math.floor(Math.random() * alphabet.length)];
  return s;
}

export const adminListWalletCreditCodes = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context.supabase, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    await supabaseAdmin.rpc("expire_wallet_credit_codes");
    const { data: codes } = await supabaseAdmin
      .from("wallet_credit_codes")
      .select("*")
      .order("created_at", { ascending: false });
    const redeemerIds = Array.from(new Set((codes ?? []).map((c: any) => c.redeemed_by).filter(Boolean)));
    let profiles: any[] = [];
    if (redeemerIds.length) {
      const { data } = await supabaseAdmin
        .from("profiles")
        .select("id, first_name, last_name, email, user_code, country, phone")
        .in("id", redeemerIds);
      profiles = data ?? [];
    }
    const pMap = new Map(profiles.map((p) => [p.id, p]));
    return (codes ?? []).map((c: any) => ({
      ...c,
      redeemer: c.redeemed_by ? pMap.get(c.redeemed_by) ?? null : null,
    }));
  });

export const adminCreateWalletCreditCode = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) =>
    z.object({
      code: z.string().trim().min(4).max(32).optional().nullable(),
      amount: z.number().positive(),
      expires_at: z.string().datetime(),
    }).parse(i),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const code = (data.code?.trim() || genCode()).toUpperCase();
    const { data: row, error } = await supabaseAdmin
      .from("wallet_credit_codes")
      .insert({ code, amount: data.amount, expires_at: data.expires_at, created_by: context.userId })
      .select("*")
      .single();
    if (error) throw new Error(error.message);
    return row;
  });

export const adminRevokeWalletCreditCode = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ id: z.string().uuid() }).parse(i))
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin
      .from("wallet_credit_codes")
      .update({ revoked_at: new Date().toISOString() })
      .eq("id", data.id)
      .is("revoked_at", null);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const adminDeleteWalletCreditCode = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ id: z.string().uuid() }).parse(i))
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin.from("wallet_credit_codes").delete().eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const redeemMyWalletCreditCode = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ code: z.string().trim().min(1).max(64) }).parse(i))
  .handler(async ({ data, context }) => {
    const { data: res, error } = await context.supabase.rpc("redeem_wallet_credit_code", { _code: data.code });
    if (error) throw new Error(error.message);
    const row = Array.isArray(res) ? res[0] : res;
    return { amount: Number(row?.amount ?? 0), new_balance: Number(row?.new_balance ?? 0) };
  });
