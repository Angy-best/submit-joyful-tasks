import jsPDF from "jspdf";
import { formatUsd, formatLongDate, PRICING_LABEL, type PricingModel } from "@/lib/pricing";

export type DeliverableOrder = {
  order_code: string;
  service_name: string;
  category?: string | null;
  title: string;
  pricing_model?: string;
  unit_price?: number | string;
  quantity?: number | string;
  price?: number | string;
  delivery_days?: number;
  expected_delivery?: string;
  created_at?: string;
  delivery_body?: string | null;
};

const RIGHTS_TEXT =
  "All content, files, and materials uploaded or submitted remain the intellectual property of their respective owners. Submit Tasks does not claim ownership of, reproduce, or distribute user content except as necessary to provide the requested services.";

const RED: [number, number, number] = [229, 57, 53];

function drawLogo(doc: jsPDF, x: number, y: number, size = 32) {
  const s = size / 48;
  const p = (px: number, py: number): [number, number] => [x + px * s, y + py * s];
  doc.setFillColor(...RED);
  const l1 = p(6, 42), l2 = p(20, 42), l3 = p(26, 30), l4 = p(19, 30);
  (doc as any).triangle(l1[0], l1[1], l2[0], l2[1], l3[0], l3[1], "F");
  (doc as any).triangle(l1[0], l1[1], l3[0], l3[1], l4[0], l4[1], "F");
  const r1 = p(42, 42), r2 = p(28, 42), r3 = p(22, 30), r4 = p(29, 30);
  (doc as any).triangle(r1[0], r1[1], r2[0], r2[1], r3[0], r3[1], "F");
  (doc as any).triangle(r1[0], r1[1], r3[0], r3[1], r4[0], r4[1], "F");
  const t1 = p(24, 6), t2 = p(14, 26), t3 = p(34, 26);
  (doc as any).triangle(t1[0], t1[1], t2[0], t2[1], t3[0], t3[1], "F");
  doc.setFillColor(255, 255, 255);
  const i1 = p(24, 18), i2 = p(20, 26), i3 = p(28, 26);
  (doc as any).triangle(i1[0], i1[1], i2[0], i2[1], i3[0], i3[1], "F");
}

type Seg = { text: string; bold: boolean; italic: boolean };
type Block = { segs: Seg[]; bullet?: string };

/** Flatten delivered rich text into printable blocks, keeping bold / italic runs. */
export function htmlToBlocks(html: string): Block[] {
  if (typeof window === "undefined") return [];
  const doc = new DOMParser().parseFromString(`<div>${html ?? ""}</div>`, "text/html");
  const root = doc.body.firstElementChild as HTMLElement | null;
  const blocks: Block[] = [];
  let current: Block = { segs: [] };
  const push = () => {
    if (current.segs.some((s) => s.text.trim())) blocks.push(current);
    current = { segs: [] };
  };

  function walk(node: Node, bold: boolean, italic: boolean, bullet?: string) {
    if (node.nodeType === Node.TEXT_NODE) {
      const text = (node.textContent ?? "").replace(/\s+/g, " ");
      if (text) current.segs.push({ text, bold, italic });
      return;
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return;
    const el = node as HTMLElement;
    const tag = el.tagName.toLowerCase();
    if (tag === "br") { push(); return; }
    const nextBold = bold || tag === "b" || tag === "strong";
    const nextItalic = italic || tag === "i" || tag === "em";
    const isBlock = ["p", "div", "li", "ul", "ol"].includes(tag);
    if (isBlock && tag !== "ul" && tag !== "ol") push();
    if (tag === "li") {
      const parent = el.parentElement?.tagName.toLowerCase();
      const index = Array.from(el.parentElement?.children ?? []).indexOf(el) + 1;
      current.bullet = parent === "ol" ? `${index}.` : "\u2022";
    } else if (bullet) {
      current.bullet = bullet;
    }
    el.childNodes.forEach((child) => walk(child, nextBold, nextItalic, tag === "li" ? current.bullet : undefined));
    if (isBlock && tag !== "ul" && tag !== "ol") push();
  }

  if (root) root.childNodes.forEach((n) => walk(n, false, false));
  push();
  return blocks;
}

export function createDeliverablePdf(order: DeliverableOrder, customerName?: string) {
  const doc = new jsPDF({ unit: "pt", format: "letter" });
  const left = 48;
  const right = 564;
  const width = right - left;
  const bottom = 740;
  let y = 60;

  const newPageIfNeeded = (needed: number) => {
    if (y + needed > bottom) { doc.addPage(); y = 60; }
  };

  // Header
  drawLogo(doc, left, y - 4, 44);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(30);
  doc.setTextColor(20);
  doc.text("Submit Tasks", left + 58, y + 24);
  y += 44;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(12);
  doc.setTextColor(110);
  doc.text(order.title || order.service_name, left, y);
  y += 26;

  // Task details in a red lined box
  const details: [string, string][] = [
    ["Order ID", `#${order.order_code}`],
    ["Task", order.title || order.service_name],
    ["Service", order.service_name],
    ["Category", order.category || "Not set"],
    ["Customer", customerName || "Not set"],
    order.pricing_model
      ? ["Pricing", `${formatUsd(Number(order.unit_price ?? 0))} ${PRICING_LABEL[order.pricing_model as PricingModel] ?? ""}`]
      : ["Pricing", "Not set"],
    ["Total paid", order.price != null ? formatUsd(Number(order.price)) : "Not set"],
    ["Delivered", new Date().toLocaleString()],
    ["Expected delivery", order.expected_delivery ? formatLongDate(new Date(order.expected_delivery)) : "Not set"],
  ];

  const pad = 14;
  const detailLines = details.map(([k, v]) => ({ k, lines: doc.splitTextToSize(String(v), width - pad * 2 - 150) }));
  const detailsHeight = pad * 2 + detailLines.reduce((h, d) => h + 16 * Math.max(1, d.lines.length), 0);
  newPageIfNeeded(detailsHeight);
  doc.setDrawColor(...RED);
  doc.setLineWidth(1);
  doc.roundedRect(left, y, width, detailsHeight, 6, 6);
  let dy = y + pad + 10;
  doc.setFontSize(10);
  for (const d of detailLines) {
    doc.setTextColor(90);
    doc.setFont("helvetica", "bold");
    doc.text(d.k, left + pad, dy);
    doc.setTextColor(20);
    doc.setFont("helvetica", "normal");
    doc.text(d.lines, left + pad + 150, dy);
    dy += 16 * Math.max(1, d.lines.length);
  }
  y += detailsHeight + 22;

  // Delivered body in a red lined box
  const blocks = htmlToBlocks(order.delivery_body ?? "");
  const bodyPad = 16;
  const lineH = 16;
  const innerWidth = width - bodyPad * 2;

  // Measure so the box can be drawn behind the text page by page.
  type Line = { segs: Seg[]; indent: number };
  const lines: Line[] = [];
  for (const b of blocks) {
    const indent = b.bullet ? 18 : 0;
    let currentLine: Seg[] = [];
    let currentWidth = 0;
    const prefix = b.bullet ? `${b.bullet} ` : "";
    if (prefix) { currentLine.push({ text: prefix, bold: false, italic: false }); currentWidth += doc.getTextWidth(prefix); }
    for (const seg of b.segs) {
      const words = seg.text.split(" ").filter((w) => w !== "");
      for (const word of words) {
        doc.setFont("helvetica", seg.bold && seg.italic ? "bolditalic" : seg.bold ? "bold" : seg.italic ? "italic" : "normal");
        doc.setFontSize(11);
        const w = doc.getTextWidth(word + " ");
        if (currentWidth + w > innerWidth - indent && currentLine.length > 0) {
          lines.push({ segs: currentLine, indent });
          currentLine = [];
          currentWidth = 0;
        }
        currentLine.push({ text: word + " ", bold: seg.bold, italic: seg.italic });
        currentWidth += w;
      }
    }
    if (currentLine.length) lines.push({ segs: currentLine, indent });
    lines.push({ segs: [], indent: 0 }); // paragraph spacing
  }
  while (lines.length && lines[lines.length - 1].segs.length === 0) lines.pop();

  if (lines.length > 0) {
    let i = 0;
    while (i < lines.length) {
      const available = bottom - y - bodyPad * 2;
      const fit = Math.max(1, Math.floor(available / lineH));
      const chunk = lines.slice(i, i + fit);
      const boxH = chunk.length * lineH + bodyPad * 2;
      doc.setDrawColor(...RED);
      doc.setLineWidth(1);
      doc.roundedRect(left, y, width, boxH, 6, 6);
      let ly = y + bodyPad + 11;
      for (const line of chunk) {
        let lx = left + bodyPad + line.indent;
        for (const seg of line.segs) {
          doc.setFont("helvetica", seg.bold && seg.italic ? "bolditalic" : seg.bold ? "bold" : seg.italic ? "italic" : "normal");
          doc.setFontSize(11);
          doc.setTextColor(20);
          doc.text(seg.text, lx, ly);
          lx += doc.getTextWidth(seg.text);
        }
        ly += lineH;
      }
      y += boxH + 18;
      i += chunk.length;
      if (i < lines.length) { doc.addPage(); y = 60; }
    }
  }

  // Ownership notice uses smaller, softer text than the delivered content.
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  const rightsLines = doc.splitTextToSize(RIGHTS_TEXT, width - bodyPad * 2);
  const rightsLineH = 13;
  const rightsH = rightsLines.length * rightsLineH + bodyPad * 2;
  newPageIfNeeded(rightsH);
  doc.setDrawColor(...RED);
  doc.setLineWidth(1);
  doc.roundedRect(left, y, width, rightsH, 6, 6);
  doc.setTextColor(105);
  doc.text(rightsLines, left + bodyPad, y + bodyPad + 9, { lineHeightFactor: rightsLineH / 9 });

  return doc;
}

export async function generateDeliverablePdf(order: DeliverableOrder, customerName?: string) {
  const safeTitle = (order.title || order.service_name || "deliverable").replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "").slice(0, 60).toLowerCase();
  const filename = `${safeTitle || "deliverable"}-${order.order_code}.pdf`;
  const doc = createDeliverablePdf(order, customerName);
  const blob = doc.output("blob");
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.rel = "noopener";
  link.style.display = "none";
  document.body.appendChild(link);

  try {
    link.click();
    await new Promise<void>((resolve) => window.setTimeout(resolve, 1_000));
  } finally {
    link.remove();
    URL.revokeObjectURL(url);
  }
}
