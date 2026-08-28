import { createFileRoute } from "@tanstack/react-router";
import { createClient } from "@supabase/supabase-js";

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

export const Route = createFileRoute("/api/public/hooks/flutterwave")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const raw = await request.text();

        const admin = createClient(
          process.env.SUPABASE_URL!,
          process.env.SUPABASE_SERVICE_ROLE_KEY!,
          { auth: { autoRefreshToken: false, persistSession: false } },
        );

        const { data: cfgRow } = await admin
          .from("app_settings")
          .select("value")
          .eq("key", "flutterwave_config")
          .maybeSingle();
        const secretHash = (cfgRow as any)?.value?.secret_hash;
        const sent = request.headers.get("verif-hash") ?? request.headers.get("verif_hash");
        if (!secretHash || !sent || sent !== secretHash) return json({ error: "Unauthorized" }, 401);

        let payload: any;
        try { payload = JSON.parse(raw); } catch { return json({ error: "Invalid payload" }, 400); }

        const d = payload?.data ?? payload;
        const txId = d?.id != null ? String(d.id) : null;
        const status = String(d?.status ?? "").toLowerCase();
        const amountPaid = Number(d?.amount ?? 0);
        const currencyPaid = String(d?.currency ?? "").toUpperCase();
        const email = String(d?.customer?.email ?? "").trim().toLowerCase();
        const name = d?.customer?.name ?? null;
        const paymentType = d?.payment_type ?? null;
        const flwRef = d?.flw_ref ?? d?.tx_ref ?? null;

        if (!txId) return json({ error: "Missing transaction id" }, 400);

        // Never credit the same provider transaction twice.
        const { data: seen } = await admin
          .from("wallet_topups")
          .select("id, status")
          .eq("provider", "flutterwave")
          .eq("provider_tx_id", txId)
          .maybeSingle();
        if (seen) return json({ ok: true, duplicate: true });

        const flag = async (reason: string, userId: string | null, expected: number | null) => {
          const { makeFundingId } = await import("@/lib/topups");
          await admin.from("wallet_topups").insert({
            funding_id: makeFundingId(),
            user_id: userId,
            amount: expected ?? amountPaid,
            currency: currencyPaid || "USD",
            status: "review",
            provider_tx_id: txId,
            provider_ref: flwRef,
            payment_type: paymentType,
            customer_email: email || null,
            customer_name: name,
            amount_paid: amountPaid,
            currency_paid: currencyPaid,
            raw: payload,
            review_reason: reason,
          });
          return json({ ok: true, flagged: true });
        };

        if (status !== "successful") return await flag(`Payment status reported as "${status || "unknown"}"`, null, null);

        // Identify the payer from the verified customer email on the payment.
        let userId: string | null = null;
        if (email) {
          const { data: profile } = await admin
            .from("profiles")
            .select("id")
            .ilike("email", email)
            .maybeSingle();
          userId = (profile as any)?.id ?? null;
        }
        if (!userId) return await flag("Payment could not be matched to a Submit Tasks account", null, null);

        // Match the payment against a pending fixed-amount selection.
        const { data: pending } = await admin
          .from("wallet_topups")
          .select("*")
          .eq("user_id", userId)
          .eq("status", "pending")
          .order("created_at", { ascending: false })
          .limit(20);

        const match = (pending ?? []).find(
          (p: any) => Number(p.amount) === amountPaid && String(p.currency).toUpperCase() === currencyPaid,
        );
        if (!match) {
          return await flag(
            `Amount or currency does not match a selected top-up (paid ${amountPaid} ${currencyPaid})`,
            userId,
            null,
          );
        }

        await admin
          .from("wallet_topups")
          .update({
            provider_tx_id: txId,
            provider_ref: flwRef,
            payment_type: paymentType,
            customer_email: email,
            customer_name: name,
            amount_paid: amountPaid,
            currency_paid: currencyPaid,
            raw: payload,
            status: "confirmed",
          })
          .eq("id", match.id);

        const { creditTopup } = await import("@/lib/topups.server");
        const balance = await creditTopup(admin, match.id);
        return json({ ok: true, credited: balance != null });
      },
    },
  },
});
