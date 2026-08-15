import type jsPDF from "jspdf";

export type PdfDownloadTarget = Window | null;

export function preparePdfDownload(): PdfDownloadTarget {
  // Kept for call-site compatibility. Opening a reserved tab sends Android
  // users to Chrome instead of saving the file, so downloads now stay in-page.
  return null;
}

function clickDownload(url: string, filename: string) {
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.rel = "noopener";
  link.style.display = "none";
  document.body.appendChild(link);
  link.click();
  window.setTimeout(() => link.remove(), 1000);
}

export async function saveDownloadUrl(
  url: string,
  filename = "download",
  _preparedTarget?: PdfDownloadTarget,
) {
  try {
    const response = await fetch(url);
    if (!response.ok) throw new Error("Download failed");
    const blobUrl = URL.createObjectURL(await response.blob());
    clickDownload(blobUrl, filename);
    window.setTimeout(() => URL.revokeObjectURL(blobUrl), 60_000);
  } catch {
    // Signed storage URLs include attachment headers. Keep this fallback in
    // the current page and never open a missing Lovable route in a new tab.
    clickDownload(url, filename);
  }
}

/**
 * Download a generated PDF reliably.
 * jsPDF's own save() can silently do nothing in some browsers, so we build the
 * blob ourselves, click a real anchor attached to the document, and fall back
 * to opening the blob in a new tab if the click is blocked.
 */
export function savePdfDocument(doc: jsPDF, filename: string, preparedTarget?: PdfDownloadTarget) {
  const safe = filename.endsWith(".pdf") ? filename : `${filename}.pdf`;
  const blob = doc.output("blob");
  const url = URL.createObjectURL(blob);

  try {
    clickDownload(url, safe);
  } catch {
    doc.save(safe);
  }
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
