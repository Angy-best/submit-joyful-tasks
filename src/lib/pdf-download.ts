import type jsPDF from "jspdf";

/**
 * Download a generated PDF reliably.
 * jsPDF's own save() can silently do nothing in some browsers, so we build the
 * blob ourselves, click a real anchor attached to the document, and fall back
 * to opening the blob in a new tab if the click is blocked.
 */
export function savePdfDocument(doc: jsPDF, filename: string) {
  const safe = filename.endsWith(".pdf") ? filename : `${filename}.pdf`;
  const blob = doc.output("blob");
  const url = URL.createObjectURL(blob);
  try {
    const link = document.createElement("a");
    link.href = url;
    link.download = safe;
    link.rel = "noopener";
    link.style.display = "none";
    document.body.appendChild(link);
    link.click();
    link.remove();
  } catch {
    window.open(url, "_blank", "noopener");
  }
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
