export type PricingModel =
  | "per_word"
  | "per_minute"
  | "per_slide"
  | "per_page"
  | "per_email"
  | "per_design"
  | "per_project";

export const PRICING_LABEL: Record<PricingModel, string> = {
  per_word: "per word",
  per_minute: "per minute",
  per_slide: "per slide",
  per_page: "per page",
  per_email: "per email",
  per_design: "per design",
  per_project: "flat project fee",
};

export const QUANTITY_LABEL: Record<PricingModel, string> = {
  per_word: "words",
  per_minute: "minutes",
  per_slide: "slides",
  per_page: "pages",
  per_email: "emails",
  per_design: "designs",
  per_project: "project",
};

// Services priced per uploaded page: the quantity is the page count of the
// document the customer uploads, never a number they type in.
export const UPLOADED_PAGES_SLUGS = new Set<string>([
  "ebook-formatting",
  "survey-to-report",
  "key-findings-doc",
  "research-insights-summary",
  "spreadsheet-narrative",
  "proofread-translated-document",
  "document-translation",
  "article-to-pdf",
  "proposal-doc-creation",
]);


export function computePrice(model: PricingModel, unitPrice: number, quantity: number): number {
  if (model === "per_project") return round2(unitPrice);
  const q = model === "per_minute" ? Math.ceil(quantity) : Math.max(0, Math.round(quantity));
  return round2(unitPrice * q);
}

export function round2(n: number) {
  return Math.round(n * 100) / 100;
}

export function countWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}

export function formatUsd(n: number) {
  return n.toLocaleString("en-US", { style: "currency", currency: "USD" });
}

export function addBusinessDays(from: Date, days: number): Date {
  const d = new Date(from);
  d.setDate(d.getDate() + days);
  return d;
}

export function formatLongDate(d: Date | null | undefined): string {
  if (!d) return "";
  return d.toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" });
}
