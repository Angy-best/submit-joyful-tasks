import jsPDF from "jspdf";
import { savePdfDocument } from "@/lib/pdf-download";
import { formatUsd } from "@/lib/pricing";

export type TopupRecord = {
  funding_id: string;
  amount: number | string;
  currency?: string | null;
  status: string;
  provider_tx_id?: string | null;
  provider_ref?: string | null;
  payment_type?: string | null;
  customer_email?: string | null;
  customer_name?: string | null;
  amount_paid?: number | string | null;
  currency_paid?: string | null;
  balance_after?: number | string | null;
  created_at: string;
  credited_at?: string | null;
  review_reason?: string | null;
  profile?: { user_code?: string | null; email?: string | null; first_name?: string | null; last_name?: string | null } | null;
};

export function downloadTopupPdf(t: TopupRecord) {
  const doc = new jsPDF({ unit: "pt", format: "a4" });
  const left = 48;
  let y = 60;

  doc.setTextColor(229, 57, 53);
  doc.setFontSize(20);
  doc.text("Submit Tasks", left, y);
  doc.setTextColor(20, 20, 20);
  doc.setFontSize(14);
  y += 26;
  doc.text("Wallet transaction record", left, y);

  y += 30;
  doc.setFontSize(11);
  const name = `${t.profile?.first_name ?? ""} ${t.profile?.last_name ?? ""}`.trim() || t.customer_name || "N/A";
  const rows: [string, string][] = [
    ["Funding ID", t.funding_id],
    ["Amount", formatUsd(Number(t.amount))],
    ["Currency", t.currency ?? "USD"],
    ["Payment status", t.status],
    ["Payment method", t.payment_type ?? "N/A"],
    ["FWID ID", t.provider_tx_id ?? "N/A"],
    ["Transaction reference", t.provider_ref ?? "N/A"],
    ["Amount received", t.amount_paid != null ? `${t.amount_paid} ${t.currency_paid ?? ""}`.trim() : "N/A"],
    ["Wallet ID", t.profile?.user_code ?? "N/A"],
    ["Account name", name],
    ["Email", t.profile?.email ?? t.customer_email ?? "N/A"],
    ["New wallet balance", t.balance_after != null ? formatUsd(Number(t.balance_after)) : "N/A"],
    ["Created", new Date(t.created_at).toLocaleString()],
    ["Credited", t.credited_at ? new Date(t.credited_at).toLocaleString() : "Not credited"],
  ];
  if (t.review_reason) rows.push(["Review note", t.review_reason]);

  for (const [k, v] of rows) {
    doc.setTextColor(110, 110, 110);
    doc.text(k, left, y);
    doc.setTextColor(20, 20, 20);
    doc.text(String(v), left + 190, y, { maxWidth: 300 });
    y += 20;
  }

  savePdfDocument(doc, `wallet-${t.funding_id}.pdf`);
}
