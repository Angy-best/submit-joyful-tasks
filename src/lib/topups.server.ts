// Server-only helpers for wallet top-ups. Never imported by client code.

export type TopupRow = {
  id: string;
  funding_id: string;
  user_id: string | null;
  amount: number | string;
  currency: string;
  status: string;
  provider_tx_id: string | null;
  provider_ref: string | null;
  payment_type: string | null;
  customer_email: string | null;
};

/**
 * Credit a confirmed top-up to the owner's wallet exactly once.
 * Returns the new balance, or null when the row was already credited.
 */
export async function creditTopup(admin: any, topupId: string) {
  const { data: topup } = await admin
    .from("wallet_topups")
    .select("*")
    .eq("id", topupId)
    .maybeSingle();
  if (!topup) throw new Error("Top-up not found");
  if (topup.status === "credited" || topup.credited_at) return null;
  if (!topup.user_id) throw new Error("Top-up is not linked to a user");

  const { data: profile } = await admin
    .from("profiles")
    .select("wallet_balance, user_code, first_name, last_name, email")
    .eq("id", topup.user_id)
    .maybeSingle();
  if (!profile) throw new Error("Profile not found");

  const amount = Number(topup.amount);
  const newBalance = Math.round((Number(profile.wallet_balance ?? 0) + amount) * 100) / 100;

  await admin.from("profiles").update({ wallet_balance: newBalance }).eq("id", topup.user_id);

  await admin.from("wallet_transactions").insert({
    user_id: topup.user_id,
    amount,
    type: "deposit",
    description: `Wallet top-up, funding ID ${topup.funding_id}${topup.provider_tx_id ? `, FWID ${topup.provider_tx_id}` : ""}`,
    balance_after: newBalance,
  });

  await admin
    .from("wallet_topups")
    .update({ status: "credited", credited_at: new Date().toISOString(), balance_after: newBalance })
    .eq("id", topup.id);

  const fullName = `${profile.first_name ?? ""} ${profile.last_name ?? ""}`.trim();
  await admin.from("user_messages").insert({
    user_id: topup.user_id,
    subject: "Wallet Funded Successfully",
    body:
      `Your wallet has been funded successfully.\n\n` +
      `Funding ID: ${topup.funding_id}\n` +
      `Amount funded: $${amount.toFixed(2)}\n` +
      `Payment method: ${topup.payment_type ?? "Card"}\n` +
      `FWID ID: ${topup.provider_tx_id ?? "N/A"}\n` +
      `Transaction reference: ${topup.provider_ref ?? "N/A"}\n` +
      `Wallet ID: ${profile.user_code ?? "N/A"}\n` +
      `Account name: ${fullName || "N/A"}\n` +
      `Email: ${profile.email ?? topup.customer_email ?? "N/A"}\n` +
      `New wallet balance: $${newBalance.toFixed(2)}\n\n` +
      `Tap "Download receipt" below to save a PDF copy.`,
    category: "Wallet Receipt",
    color: "#16a34a",
    cta_label: "Open wallet",
    cta_href: "/wallet",
  });

  return newBalance;
}
