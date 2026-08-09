import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import * as XLSX from "xlsx";
import { savePdfDocument } from "@/lib/pdf-download";

export type ExportColumn<T = any> = { key: string; label: string; get: (row: T) => string | number };

export function exportListAsPdf<T>(opts: {
  title: string;
  columns: ExportColumn<T>[];
  rows: T[];
  filename: string;
}) {
  const doc = new jsPDF({ orientation: "landscape", unit: "pt", format: "a4" });
  doc.setFontSize(14);
  doc.text(opts.title, 40, 40);
  doc.setFontSize(9);
  doc.text(`Generated ${new Date().toLocaleString()} · ${opts.rows.length} rows`, 40, 56);
  autoTable(doc, {
    startY: 72,
    head: [opts.columns.map((c) => c.label)],
    body: opts.rows.map((r) => opts.columns.map((c) => String(c.get(r) ?? ""))),
    styles: { fontSize: 8, cellPadding: 4, overflow: "linebreak" },
    headStyles: { fillColor: [30, 41, 59], textColor: 255 },
    alternateRowStyles: { fillColor: [248, 250, 252] },
  });
  savePdfDocument(doc, opts.filename);
}

export function exportListAsXlsx<T>(opts: {
  sheet: string;
  columns: ExportColumn<T>[];
  rows: T[];
  filename: string;
}) {
  const aoa = [
    opts.columns.map((c) => c.label),
    ...opts.rows.map((r) => opts.columns.map((c) => c.get(r) ?? "")),
  ];
  const ws = XLSX.utils.aoa_to_sheet(aoa);
  const widths = opts.columns.map((c) => ({ wch: Math.min(40, Math.max(c.label.length + 2, 12)) }));
  (ws as any)["!cols"] = widths;
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, opts.sheet.slice(0, 30));
  XLSX.writeFile(wb, opts.filename.endsWith(".xlsx") ? opts.filename : `${opts.filename}.xlsx`);
}
