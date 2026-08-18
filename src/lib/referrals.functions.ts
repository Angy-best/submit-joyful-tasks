import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export const REFERRAL_REWARD = 5;
export const REFERRAL_MIN_DEPOSIT = 10;
export const REFERRAL_MIN_WITHDRAW = 30;
export const REFERRAL_MAX_EARNINGS = 50;

async function assertAdmin(supabase: any, userId: string) {
  const { data } = await supabase.rpc("has_role", { _user_id: userId, _role: "admin" });
  if (!data) throw new Error("Forbidden");
}

function slugPart(v: string | null | undefined, fallback: string) {
  const s = String(v ?? "").replace(/[^A-Za-z]/g, "").slice(0, 4).toLowerCase();
  return s || fallback;
}

function randomTail() {
  const alphabet = "abcdefghjkmnpqrstuvwxyz23456789";
  let s = "";
  for (let i = 0; i < 5; i++) s += alphabet[Math.floor(Math.random() * alphabet.length)];
  return s;
}

type RefRow = {
  no: number;
  username: string;
  first_name: string;
  last_name: string;
  created: string;
  deposit: number;
  depositLabel: string;
  reward: number;
  status: "Earned" | "Not earned";
};

async function buildRows(admin: any, referrerId: string) {
  const { data: signups } = await admin
    .from("referral_signups" as any)
    .select("referred_user_id, created_at")
    .eq("referrer_id", referrerId)
    .order("created_at", { ascending: true });

  const ids = (signups ?? []).map((s: any) => s.referred_user_id);
  if (!ids.length) return { rows: [] as RefRow[], totalEarned: 0 };

  const { data: profiles } = await admin
    .from("profiles")
    .select("id, user_code, first_name, last_name")
    .in("id", ids);
  const pMap = new Map((profiles ?? []).map((p: any) => [p.id, p]));

  const { data: txns } = await admin
    .from("wallet_transactions")
    .select("user_id, amount, type")
    .in("user_id", ids)
    .eq("type", "deposit");
  const depMap = new Map<string, number>();
  for (const t of txns ?? []) {
    const amt = Number((t as any).amount) || 0;
    if (amt <= 0) continue;
    depMap.set((t as any).user_id, (depMap.get((t as any).user_id) ?? 0) + amt);
  }

  let totalEarned = 0;
  const rows: RefRow[] = (signups ?? []).map((s: any, i: number) => {
    const p: any = pMap.get(s.referred_user_id) ?? {};
    const deposit = depMap.get(s.referred_user_id) ?? 0;
    const earned = deposit >= REFERRAL_MIN_DEPOSIT;
    let reward = 0;
    if (earned && totalEarned + REFERRAL_REWARD <= REFERRAL_MAX_EARNINGS) {
      reward = REFERRAL_REWARD;
      totalEarned += REFERRAL_REWARD;
    }
    return {
      no: i + 1,
      username: p.user_code ?? "Pending",
      first_name: p.first_name ?? "",
      last_name: p.last_name ?? "",
      created: s.created_at,
      deposit,
      depositLabel: earned ? `> $${REFERRAL_MIN_DEPOSIT}` : `< $${REFERRAL_MIN_DEPOSIT}`,
      reward,
      status: earned ? "Earned" : "Not earned",
    };
  });

  return { rows, totalEarned };
}

export const getMyReferral = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: account } = await supabaseAdmin
      .from("referral_accounts" as any)
      .select("*")
      .eq("user_id", context.userId)
      .maybeSingle();

    if (!account) {
      return { joined: false, code: null as string | null, rows: [] as RefRow[], totalEarned: 0, payout: null as any, withdrawals: [] as any[] };
    }

    const { rows, totalEarned } = await buildRows(supabaseAdmin, context.userId);
    const { data: withdrawals } = await supabaseAdmin
      .from("referral_withdrawals" as any)
      .select("id, amount, status, created_at, paypal_email")
      .eq("user_id", context.userId)
      .order("created_at", { ascending: false });

    const a: any = account;
    return {
      joined: true,
      code: a.code as string,
      rows,
      totalEarned,
      payout: a.payout_submitted_at
        ? {
            first_name: a.payout_first_name,
            last_name: a.payout_last_name,
            email: a.payout_email,
            paypal_email: a.payout_paypal_email,
            submitted_at: a.payout_submitted_at,
          }
        : null,
      withdrawals: withdrawals ?? [],
    };
  });

export const joinReferral = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: existing } = await supabaseAdmin
      .from("referral_accounts" as any)
      .select("code")
      .eq("user_id", context.userId)
      .maybeSingle();
    if (existing) return { code: (existing as any).code as string };

    const { data: prof } = await supabaseAdmin
      .from("profiles")
      .select("first_name, last_name")
      .eq("id", context.userId)
      .maybeSingle();

    const base = `${slugPart((prof as any)?.first_name, "user")}${slugPart((prof as any)?.last_name, "ref")}`;
    for (let attempt = 0; attempt < 6; attempt++) {
      const code = `${base}-${randomTail()}`;
      const { error } = await supabaseAdmin
        .from("referral_accounts" as any)
        .insert({ user_id: context.userId, code } as any);
      if (!error) return { code };
    }
    throw new Error("Could not create a referral link, please try again");
  });

// Links the signed-in user to the member whose referral code they arrived with.
export const attachReferral = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ code: z.string().trim().min(3).max(64) }).parse(i))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: account } = await supabaseAdmin
      .from("referral_accounts" as any)
      .select("user_id")
      .ilike("code", data.code)
      .maybeSingle();
    if (!account) return { ok: false };
    const referrerId = (account as any).user_id as string;
    if (referrerId === context.userId) return { ok: false };

    const { data: already } = await supabaseAdmin
      .from("referral_signups" as any)
      .select("id")
      .eq("referred_user_id", context.userId)
      .maybeSingle();
    if (already) return { ok: false };

    const { error } = await supabaseAdmin
      .from("referral_signups" as any)
      .insert({ referrer_id: referrerId, referred_user_id: context.userId } as any);
    if (error) return { ok: false };
    return { ok: true };
  });

export const requestReferralWithdrawal = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) =>
    z
      .object({
        firstName: z.string().trim().min(1).max(80),
        lastName: z.string().trim().min(1).max(80),
        email: z.string().trim().email().max(255),
        paypalEmail: z.string().trim().email().max(255),
      })
      .parse(i),
  )
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: account } = await supabaseAdmin
      .from("referral_accounts" as any)
      .select("user_id")
      .eq("user_id", context.userId)
      .maybeSingle();
    if (!account) throw new Error("Join the referral program first");

    const { totalEarned } = await buildRows(supabaseAdmin, context.userId);
    if (totalEarned < REFERRAL_MIN_WITHDRAW) {
      throw new Error(`You need at least $${REFERRAL_MIN_WITHDRAW} in referral rewards to cash out`);
    }
    const amount = Math.min(totalEarned, REFERRAL_MAX_EARNINGS);

    await supabaseAdmin.from("referral_withdrawals" as any).insert({
      user_id: context.userId,
      amount,
      first_name: data.firstName,
      last_name: data.lastName,
      email: data.email,
      paypal_email: data.paypalEmail,
    } as any);

    await supabaseAdmin
      .from("referral_accounts" as any)
      .update({
        payout_first_name: data.firstName,
        payout_last_name: data.lastName,
        payout_email: data.email,
        payout_paypal_email: data.paypalEmail,
        payout_submitted_at: new Date().toISOString(),
      } as any)
      .eq("user_id", context.userId);

    await supabaseAdmin.from("user_messages").insert({
      user_id: context.userId,
      subject: "Referral withdrawal request received",
      body:
        `We have received your referral withdrawal request of $${amount.toFixed(2)}.\n\n` +
        `PayPal email: ${data.paypalEmail}\n\n` +
        "Our team will review it and send your payment shortly.",
      category: "Referral",
      color: "#16a34a",
    } as any);

    return { ok: true, amount };
  });

export const adminListReferrers = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context.supabase, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: accounts } = await supabaseAdmin
      .from("referral_accounts" as any)
      .select("user_id, code, joined_at, payout_submitted_at")
      .order("joined_at", { ascending: false });

    const ids = (accounts ?? []).map((a: any) => a.user_id);
    if (!ids.length) return [];
    const { data: profiles } = await supabaseAdmin
      .from("profiles")
      .select("id, first_name, last_name, email, user_code")
      .in("id", ids);
    const pMap = new Map((profiles ?? []).map((p: any) => [p.id, p]));

    const out: any[] = [];
    for (const a of accounts ?? []) {
      const { rows, totalEarned } = await buildRows(supabaseAdmin, (a as any).user_id);
      const p: any = pMap.get((a as any).user_id) ?? {};
      out.push({
        user_id: (a as any).user_id,
        code: (a as any).code,
        joined_at: (a as any).joined_at,
        name: `${p.first_name ?? ""} ${p.last_name ?? ""}`.trim() || p.email || "Customer",
        user_code: p.user_code ?? "",
        referred_count: rows.length,
        total_earned: totalEarned,
      });
    }
    return out;
  });

export const adminReferralDetail = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ userId: z.string().uuid() }).parse(i))
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: account } = await supabaseAdmin
      .from("referral_accounts" as any)
      .select("*")
      .eq("user_id", data.userId)
      .maybeSingle();
    if (!account) throw new Error("Not found");

    const { rows, totalEarned } = await buildRows(supabaseAdmin, data.userId);
    const { data: prof } = await supabaseAdmin
      .from("profiles")
      .select("first_name, last_name, email, user_code")
      .eq("id", data.userId)
      .maybeSingle();
    const { data: withdrawals } = await supabaseAdmin
      .from("referral_withdrawals" as any)
      .select("*")
      .eq("user_id", data.userId)
      .order("created_at", { ascending: false });

    const a: any = account;
    return {
      profile: prof ?? null,
      code: a.code as string,
      rows,
      totalEarned,
      totalDeposits: rows.reduce((s, r) => s + r.deposit, 0),
      payout: a.payout_submitted_at
        ? {
            first_name: a.payout_first_name,
            last_name: a.payout_last_name,
            email: a.payout_email,
            paypal_email: a.payout_paypal_email,
            submitted_at: a.payout_submitted_at,
          }
        : null,
      withdrawals: withdrawals ?? [],
    };
  });
