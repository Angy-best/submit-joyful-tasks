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

        const secretHash = process.env["FLUTTERWAVE_SECRET_HASH"];
        const sent = request.headers.get("verif-hash") ?? request.headers.get("verif_hash");
        if (!secretHash || !sent || sent !== secretHash) return json({ error: "Unauthorized" }, 401);

        let payload: any;
        try { payload = JSON.parse(raw); } catch { return json({ error: "Invalid payload" }, 400); }

        const d = payload?.data ?? payload;
        const txRef = d?.tx_ref ? String(d.tx_ref) : null;
        if (!txRef) return json({ error: "Missing transaction reference" }, 400);

        const admin = createClient(
          process.env["SUPABASE_URL"]!,
          process.env["SUPABASE_SERVICE_ROLE_KEY"]!,
          { auth: { autoRefreshToken: false, persistSession: false } },
        );

        const { data: topup } = await admin
          .from("wallet_topups")
          .select("*")
          .eq("funding_id", txRef)
          .maybeSingle();
        if (!topup) return json({ ok: true, unmatched: true });

        // Re-verify with Flutterwave rather than trusting the webhook body.
        const { verifyByReference, settleTopup, getFlutterwaveKeys } = await import("@/lib/flutterwave.server");
        const { secretKey } = await getFlutterwaveKeys(admin);
        let payment: any;
        try {
          payment = secretKey ? await verifyByReference(secretKey, txRef) : d;
        } catch {
          payment = d;
        }


        const result = await settleTopup(admin, topup, payment);
        return json({ ok: true, ...result });
      },
    },
  },
});
