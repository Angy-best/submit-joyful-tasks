import jsPDF from "jspdf";
import { savePdfDocument, type PdfDownloadTarget } from "@/lib/pdf-download";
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

  const tab = (label: string, boxTop: number) => {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9);
    const w = doc.getTextWidth(label) + 34;
    doc.setFillColor(...RED);
    doc.roundedRect(left + 8, boxTop - 11, w, 22, 5, 5, "F");
    doc.setTextColor(255, 255, 255);
    doc.text(label, left + 8 + 17, boxTop + 3.5);
  };

  // ---------- Header ----------
  drawLogo(doc, left, 50, 46);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(26);
  doc.setTextColor(20);
  doc.text("Submit Tasks", left + 62, 74);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(11);
  doc.setTextColor(120);
  doc.text("Task Delivery", left + 63, 92);

  const badgeLeft = 410;
  const badgeWidth = right - badgeLeft;
  doc.setFillColor(...RED);
  doc.roundedRect(badgeLeft, 46, badgeWidth, 46, 6, 6, "F");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8);
  doc.setTextColor(255, 255, 255);
  doc.text("ORDER ID", badgeLeft + badgeWidth / 2, 60, { align: "center" });
  doc.setFillColor(255, 255, 255);
  doc.roundedRect(badgeLeft + 4, 66, badgeWidth - 8, 22, 4, 4, "F");
  doc.setFontSize(15);
  doc.setTextColor(...RED);
  doc.text(`#${order.order_code}`, badgeLeft + badgeWidth / 2, 82, { align: "center" });

  doc.setDrawColor(...RED);
  doc.setLineWidth(1.2);
  doc.line(left, 108, right, 108);
  y = 132;

  // ---------- Order details ----------
  const leftRows: [string, string][] = [
    ["Task", order.title || order.service_name],
    ["Service", order.service_name],
    ["Category", order.category || "Not set"],
    ["Customer", customerName || "Not set"],
  ];
  const rightRows: [string, string][] = [
    ["Pricing", order.pricing_model
      ? `${formatUsd(Number(order.unit_price ?? 0))} ${PRICING_LABEL[order.pricing_model as PricingModel] ?? ""}`.trim()
      : "Not set"],
    ["Total Paid", order.price != null ? formatUsd(Number(order.price)) : "Not set"],
    ["Expected Delivery", order.expected_delivery ? formatLongDate(new Date(order.expected_delivery)) : "Not set"],
    ["Delivered On", new Date().toLocaleString()],
  ];

  const pad = 20;
  const colWidth = (width - pad * 3) / 2;
  const measure = (rows: [string, string][]) =>
    rows.map(([k, v]) => {
      doc.setFont("helvetica", "bold");
      doc.setFontSize(11);
      return { k, lines: doc.splitTextToSize(String(v), colWidth) as string[] };
    });
  const lm = measure(leftRows);
  const rm = measure(rightRows);
  const rowHeight = (r: { lines: string[] }) => 16 + r.lines.length * 14 + 12;
  const colH = (rows: { lines: string[] }[]) => rows.reduce((h, r) => h + rowHeight(r), 0);
  const detailsHeight = pad * 2 + Math.max(colH(lm), colH(rm));

  doc.setDrawColor(...RED);
  doc.setLineWidth(1);
  doc.roundedRect(left, y, width, detailsHeight, 8, 8);
  tab("ORDER DETAILS", y);

  const drawColumn = (rows: { k: string; lines: string[] }[], x: number, last: boolean) => {
    let cy = y + pad + 12;
    rows.forEach((r, idx) => {
      doc.setFont("helvetica", "normal");
      doc.setFontSize(9);
      doc.setTextColor(130);
      doc.text(r.k, x, cy);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(11);
      doc.setTextColor(25);
      doc.text(r.lines, x, cy + 15, { lineHeightFactor: 14 / 11 });
      cy += rowHeight(r);
      if (idx < rows.length - 1) {
        doc.setDrawColor(232);
        doc.setLineWidth(0.6);
        doc.line(x, cy - 8, x + colWidth, cy - 8);
      }
    });
    if (!last) {
      doc.setDrawColor(238);
      doc.setLineWidth(0.6);
      doc.line(x + colWidth + pad / 2, y + pad, x + colWidth + pad / 2, y + detailsHeight - pad);
    }
  };
  drawColumn(lm, left + pad, false);
  drawColumn(rm, left + pad * 2 + colWidth, true);
  y += detailsHeight + 30;

  // ---------- Delivered content ----------
  const blocks = htmlToBlocks(order.delivery_body ?? "");
  const bodyPad = 20;
  const lineH = 18;
  const innerWidth = width - bodyPad * 2;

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

  const titleBoxH = 56;
  let i = 0;
  let first = true;
  do {
    const headerH = first ? titleBoxH + 12 : 0;
    const available = bottom - y - bodyPad * 2 - headerH;
    const fit = Math.max(1, Math.floor(available / lineH));
    const chunk = lines.slice(i, i + fit);
    const boxH = headerH + chunk.length * lineH + bodyPad * 2;

    doc.setDrawColor(...RED);
    doc.setLineWidth(1);
    doc.roundedRect(left, y, width, boxH, 8, 8);
    if (first) tab("DELIVERED CONTENT", y);

    let ly = y + bodyPad;
    if (first) {
      doc.setFillColor(253, 236, 236);
      doc.roundedRect(left + bodyPad, ly, innerWidth, titleBoxH, 6, 6, "F");
      doc.setFont("helvetica", "bold");
      doc.setFontSize(13);
      doc.setTextColor(...RED);
      doc.text(doc.splitTextToSize(order.title || order.service_name, innerWidth - 28)[0], left + bodyPad + 16, ly + 24);
      doc.setFont("helvetica", "normal");
      doc.setFontSize(10);
      doc.setTextColor(120);
      doc.text(`Service: ${order.service_name}`, left + bodyPad + 16, ly + 41);
      ly += titleBoxH + 12;
    }

    ly += 11;
    for (const line of chunk) {
      let lx = left + bodyPad + line.indent;
      for (const seg of line.segs) {
        doc.setFont("helvetica", seg.bold && seg.italic ? "bolditalic" : seg.bold ? "bold" : seg.italic ? "italic" : "normal");
        doc.setFontSize(11);
        doc.setTextColor(25);
        doc.text(seg.text, lx, ly);
        lx += doc.getTextWidth(seg.text);
      }
      ly += lineH;
    }

    y += boxH + 22;
    i += chunk.length;
    first = false;
    if (i < lines.length) { doc.addPage(); y = 60; }
  } while (i < lines.length);

  // ---------- Ownership notice ----------
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  const rightsLines = doc.splitTextToSize(RIGHTS_TEXT, width - bodyPad * 2 - 44);
  const rightsLineH = 13;
  const rightsH = Math.max(56, rightsLines.length * rightsLineH + bodyPad * 2);
  newPageIfNeeded(rightsH);
  doc.setDrawColor(...RED);
  doc.setLineWidth(1);
  doc.roundedRect(left, y, width, rightsH, 8, 8);
  doc.setFillColor(...RED);
  doc.circle(left + bodyPad + 11, y + rightsH / 2, 11, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.text("!", left + bodyPad + 11, y + rightsH / 2 + 4, { align: "center" });
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.setTextColor(105);
  doc.text(rightsLines, left + bodyPad + 44, y + bodyPad + 9, { lineHeightFactor: rightsLineH / 9 });

  // ---------- Footer band on every page ----------
  const pages = doc.getNumberOfPages();
  for (let p = 1; p <= pages; p++) {
    doc.setPage(p);
    doc.setFillColor(...RED);
    doc.rect(0, 762, 612, 30, "F");
    drawLogoWhite(doc, 556, 768, 20);
  }

  return doc;
}

function drawLogoWhite(doc: jsPDF, x: number, y: number, size: number) {
  const s = size / 48;
  const p = (px: number, py: number): [number, number] => [x + px * s, y + py * s];
  doc.setFillColor(255, 255, 255);
  const t1 = p(24, 6), t2 = p(10, 42), t3 = p(38, 42);
  (doc as any).triangle(t1[0], t1[1], t2[0], t2[1], t3[0], t3[1], "F");
  doc.setFillColor(...RED);
  const i1 = p(24, 22), i2 = p(17, 42), i3 = p(31, 42);
  (doc as any).triangle(i1[0], i1[1], i2[0], i2[1], i3[0], i3[1], "F");
}


export async function generateDeliverablePdf(order: DeliverableOrder, customerName?: string, preparedTarget?: PdfDownloadTarget) {
  const safeTitle = (order.title || order.service_name || "deliverable").replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "").slice(0, 60).toLowerCase();
  const filename = `${safeTitle || "deliverable"}-${order.order_code}.pdf`;
  const doc = createDeliverablePdf(order, customerName);
  savePdfDocument(doc, filename, preparedTarget);
}
