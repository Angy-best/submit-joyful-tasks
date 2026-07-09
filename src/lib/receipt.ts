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

export function generateReceiptPdf(order: ReceiptOrder, customerName?: string) {
  const doc = new jsPDF({ unit: "pt", format: "letter" });
  const left = 56;
  let y = 64;

  doc.setFont("helvetica", "bold");
  doc.setFontSize(22);
  doc.text("Submit Tasks", left, y);
  doc.setFontSize(12);
  doc.setFont("helvetica", "normal");
  y += 22;
  doc.text("Payment Receipt", left, y);
  y += 28;

  doc.setDrawColor(200);
  doc.line(left, y, 556, y);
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
  doc.line(left, y, 556, y);
  y += 24;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(14);
  doc.text("Total paid", left, y);
  doc.text(formatUsd(Number(order.price)), 556, y, { align: "right" });

  y += 40;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.setTextColor(120);
  doc.text("Thank you for your order. This receipt confirms your wallet was charged for the above service.", left, y);

  doc.save(`receipt-${order.order_code}.pdf`);
}
