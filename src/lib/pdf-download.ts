import type jsPDF from "jspdf";

export type PdfDownloadTarget = Window | null;

function needsPdfPreviewTab() {
  if (typeof navigator === "undefined" || typeof window === "undefined") return false;
  const platform = navigator.platform ?? "";
  const userAgent = navigator.userAgent ?? "";
  const isIos = /iPad|iPhone|iPod/.test(userAgent);
  const isTouchMac = platform === "MacIntel" && navigator.maxTouchPoints > 1;
  const isAndroid = /Android/i.test(userAgent);
  const isEmbedded = window.self !== window.top;
  return isIos || isTouchMac || isAndroid || isEmbedded;
}

/**
 * Reserve a browser tab while the tap is still active. iOS Safari blocks a
 * PDF tab opened after an awaited request because it no longer counts as a
 * direct user action.
 */
export function preparePdfDownload(): PdfDownloadTarget {
  if (typeof window === "undefined" || !needsPdfPreviewTab()) return null;
  const target = window.open("", "_blank");
  if (target) {
    target.document.title = "Preparing PDF";
    target.document.body.textContent = "Preparing your PDF...";
  }
  return target;
}

/**
 * Open a URL returned by an awaited signing request. Mobile browsers and
 * embedded previews may discard a hidden anchor click after the await, so a
 * tab reserved by preparePdfDownload() is used when available.
 */
export function saveDownloadUrl(
  url: string,
  filename = "download",
  preparedTarget?: PdfDownloadTarget,
) {
  if (preparedTarget) {
    preparedTarget.location.replace(url);
    return;
  }

  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.rel = "noopener";
  link.target = "_blank";
  link.style.position = "fixed";
  link.style.left = "-9999px";
  document.body.appendChild(link);
  link.click();
  window.setTimeout(() => link.remove(), 1000);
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

  const previewTarget = preparedTarget ?? preparePdfDownload();
  if (previewTarget) {
    previewTarget.location.replace(url);
    window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
    return;
  }

  try {
    const link = document.createElement("a");
    link.href = url;
    link.download = safe;
    link.rel = "noopener";
    link.style.position = "fixed";
    link.style.left = "-9999px";
    document.body.appendChild(link);
    link.click();
    window.setTimeout(() => link.remove(), 1000);
  } catch {
    const opened = window.open(url, "_blank", "noopener");
    if (!opened) window.location.assign(url);
  }
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
