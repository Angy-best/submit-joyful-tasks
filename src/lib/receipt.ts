import jsPDF from "jspdf";
import { formatUsd, formatLongDate, PRICING_LABEL, type PricingModel } from "@/lib/pricing";

export type ReceiptOrder = {
  order_code: string;
  service_name: string;
  category?: string | null;
  title: string;
  pricing_model: string;
  unit_price: number | string;
  quantity: number | string;
  price: number | string;
  delivery_days: number;
  expected_delivery: string;
  created_at: string;
};

// Draw the Submit Tasks logo (red mountain mark) at (x,y) with given size (pt).
function drawLogo(doc: jsPDF, x: number, y: number, size = 36) {
  const s = size / 48; // artwork is on a 48x48 grid
  const p = (px: number, py: number): [number, number] => [x + px * s, y + py * s];
  doc.setFillColor(229, 57, 53); // #E53935
  // left leg
  const l1 = p(6, 42), l2 = p(20, 42), l3 = p(26, 30), l4 = p(19, 30);
  (doc as any).triangle(l1[0], l1[1], l2[0], l2[1], l3[0], l3[1], "F");
  (doc as any).triangle(l1[0], l1[1], l3[0], l3[1], l4[0], l4[1], "F");
  // right leg
  const r1 = p(42, 42), r2 = p(28, 42), r3 = p(22, 30), r4 = p(29, 30);
  (doc as any).triangle(r1[0], r1[1], r2[0], r2[1], r3[0], r3[1], "F");
  (doc as any).triangle(r1[0], r1[1], r3[0], r3[1], r4[0], r4[1], "F");
  // peak
  const t1 = p(24, 6), t2 = p(14, 26), t3 = p(34, 26);
  (doc as any).triangle(t1[0], t1[1], t2[0], t2[1], t3[0], t3[1], "F");
  // inner cutout (white)
  doc.setFillColor(255, 255, 255);
  const i1 = p(24, 18), i2 = p(20, 26), i3 = p(28, 26);
  (doc as any).triangle(i1[0], i1[1], i2[0], i2[1], i3[0], i3[1], "F");
}

export function generateReceiptPdf(order: ReceiptOrder, customerName?: string) {
  const doc = new jsPDF({ unit: "pt", format: "letter" });
  const left = 56;
  const right = 556;
  let y = 64;

  // Logo top-right
  drawLogo(doc, right - 36, y - 6, 36);

  doc.setFont("helvetica", "bold");
  doc.setFontSize(22);
  doc.setTextColor(20);
  doc.text("Submit Tasks", left, y);
  doc.setFontSize(12);
  doc.setFont("helvetica", "normal");
  y += 22;
  doc.text("Payment Receipt", left, y);
  y += 28;

  doc.setDrawColor(200);
  doc.line(left, y, right, y);
  y += 24;

  const rows: [string, string][] = [
    ["Order ID", `#${order.order_code}`],
    ["Date", new Date(order.created_at).toLocaleString()],
    ["Customer", customerName || "—"],
    ["Service", order.service_name],
    ["Category", order.category || "—"],
    ["Title", order.title],
    ["Pricing", `${formatUsd(Number(order.unit_price))} ${PRICING_LABEL[order.pricing_model as PricingModel] ?? ""}`],
    ["Quantity", String(Number(order.quantity).toLocaleString())],
    ["Delivery", `${order.delivery_days} days`],
    ["Expected delivery", formatLongDate(new Date(order.expected_delivery))],
  ];

  doc.setFontSize(11);
  for (const [k, v] of rows) {
    doc.setFont("helvetica", "bold");
    doc.text(k, left, y);
    doc.setFont("helvetica", "normal");
    const lines = doc.splitTextToSize(v, 340);
    doc.text(lines, left + 160, y);
    y += 18 * Math.max(1, lines.length);
  }

  y += 12;
  doc.line(left, y, right, y);
  y += 24;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(14);
  doc.text("Total paid", left, y);
  doc.text(formatUsd(Number(order.price)), right, y, { align: "right" });

  y += 40;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.setTextColor(120);
  doc.text("Thank you for your order. This receipt confirms your wallet was charged for the above service.", left, y);

  doc.save(`receipt-${order.order_code}.pdf`);
}

export type WalletReceipt = {
  fundingId: string;
  amount: string;
  method: string;
  walletId: string;
  accountName: string;
  email: string;
  newBalance: string;
  dateIso: string;
};

export function generateWalletReceiptPdf(r: WalletReceipt) {
  const doc = new jsPDF({ unit: "pt", format: "letter" });
  const left = 56;
  const right = 556;
  let y = 64;

  drawLogo(doc, right - 36, y - 6, 36);

  doc.setFont("helvetica", "bold");
  doc.setFontSize(22);
  doc.setTextColor(20);
  doc.text("Submit Tasks", left, y);
  doc.setFontSize(12);
  doc.setFont("helvetica", "normal");
  y += 22;
  doc.text("Wallet Funding Receipt", left, y);
  y += 28;

  doc.setDrawColor(200);
  doc.line(left, y, right, y);
  y += 24;

  const rows: [string, string][] = [
    ["Funding ID", r.fundingId],
    ["Date", new Date(r.dateIso).toLocaleString()],
    ["Wallet ID", r.walletId],
    ["Account name", r.accountName],
    ["Email", r.email],
    ["Payment method", r.method],
    ["Transaction type", "Wallet funding"],
    ["Status", "Successful"],
    ["New wallet balance", r.newBalance],
  ];

  doc.setFontSize(11);
  for (const [k, v] of rows) {
    doc.setFont("helvetica", "bold");
    doc.text(k, left, y);
    doc.setFont("helvetica", "normal");
    const lines = doc.splitTextToSize(v, 340);
    doc.text(lines, left + 160, y);
    y += 18 * Math.max(1, lines.length);
  }

  y += 12;
  doc.line(left, y, right, y);
  y += 24;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(14);
  doc.text("Amount funded", left, y);
  doc.text(r.amount, right, y, { align: "right" });

  y += 40;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.setTextColor(120);
  doc.text("This receipt confirms that your Submit Tasks wallet was funded with the amount above.", left, y);

  const blob = doc.output("blob");
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `wallet-receipt-${r.fundingId}.pdf`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}
