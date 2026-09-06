// Server-only Flutterwave helpers. Never imported by client code.
import { creditTopup } from "@/lib/topups.server";

/**
 * Which Flutterwave credentials to use. Test mode runs on the sandbox keys so
 * payments can be walked through end to end without real money moving.
 */
export async function getFlutterwaveKeys(admin: any) {
  const { data } = await admin
    .from("app_settings")
    .select("value")
    .eq("key", "payments_test_mode")
    .maybeSingle();
  const wanted = Boolean((data as any)?.value?.enabled);
  const testPublic = process.env["FLUTTERWAVE_TEST_PUBLIC_KEY"] ?? "";
  const testSecret = process.env["FLUTTERWAVE_TEST_SECRET_KEY"] ?? "";
  const testMode = wanted && Boolean(testPublic && testSecret);
  return {
    testMode,
    testRequested: wanted,
    publicKey: testMode ? testPublic : process.env["FLUTTERWAVE_PUBLIC_KEY"] ?? "",
    secretKey: testMode ? testSecret : process.env["FLUTTERWAVE_SECRET_KEY"] ?? "",
  };
}


export type FlwPayment = {
  id?: number | string;
  tx_ref?: string;
  flw_ref?: string;
  status?: string;
  amount?: number | string;
  charged_amount?: number | string;
  currency?: string;
  payment_type?: string;
  customer?: { email?: string; name?: string };
  raw?: unknown;
};

/** Fetch the authoritative transaction record from Flutterwave by our own reference. */
export async function verifyByReference(secretKey: string, txRef: string): Promise<FlwPayment> {
  const res = await fetch(
    `https://api.flutterwave.com/v3/transactions/verify_by_reference?tx_ref=${encodeURIComponent(txRef)}`,
    { headers: { Authorization: `Bearer ${secretKey}`, "Content-Type": "application/json" } },
  );
  const body: any = await res.json().catch(() => ({}));
  if (!res.ok || body?.status !== "success" || !body?.data) {
    throw new Error(body?.message || "We could not confirm this payment yet. Please try again in a moment.");
  }
  return { ...body.data, raw: body.data } as FlwPayment;
}

/**
 * Apply a verified Flutterwave payment to a pending top-up row.
 * Credits only on a successful status with a matching amount and currency,
 * otherwise the row is flagged for admin review. Safe to call more than once.
 */
export async function settleTopup(admin: any, topup: any, payment: FlwPayment) {
  const txId = payment?.id != null ? String(payment.id) : null;
  const status = String(payment?.status ?? "").toLowerCase();
  const paid = Number(payment?.charged_amount ?? payment?.amount ?? 0);
  const currencyPaid = String(payment?.currency ?? "").toUpperCase();
  const expected = Number(topup.amount);

  if (topup.status === "credited") return { status: "credited" as const };

  // Never credit the same provider transaction twice.
  if (txId) {
    const { data: seen } = await admin
      .from("wallet_topups")
      .select("id")
      .eq("provider_tx_id", txId)
      .neq("id", topup.id)
      .maybeSingle();
    if (seen) return { status: "duplicate" as const };
  }

  const base = {
    provider_tx_id: txId,
    provider_ref: payment?.flw_ref ?? payment?.tx_ref ?? topup.provider_ref,
    payment_type: payment?.payment_type ?? null,
    customer_email: payment?.customer?.email ?? topup.customer_email,
    customer_name: payment?.customer?.name ?? topup.customer_name,
    amount_paid: paid,
    currency_paid: currencyPaid,
    raw: (payment?.raw ?? payment) as any,
  };

  const mismatch =
    status !== "successful"
      ? `Payment status reported as "${status || "unknown"}"`
      : currencyPaid !== String(topup.currency).toUpperCase()
        ? `Currency does not match the selected top-up (paid ${paid} ${currencyPaid})`
        : Math.abs(paid - expected) > 0.009
          ? `Amount does not match the selected top-up (paid ${paid} ${currencyPaid})`
          : null;

  if (mismatch) {
    await admin
      .from("wallet_topups")
      .update({ ...base, status: "review", review_reason: mismatch })
      .eq("id", topup.id);
    return { status: "review" as const, reason: mismatch };
  }

  await admin.from("wallet_topups").update({ ...base, status: "confirmed" }).eq("id", topup.id);
  const balance = await creditTopup(admin, topup.id);
  return { status: "credited" as const, balance };
}
