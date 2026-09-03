// Delivery duration scales with the workload of an order.
// Each rule: every `step` units of quantity adds one tier. The first tier takes
// `baseDays`, and every extra tier adds `incrementDays`.
export type DeliveryRule = {
  step: number;
  baseDays: number;
  incrementDays: number;
  max: number;
  unit: string;
};

const words = (baseDays: number, incrementDays = baseDays): DeliveryRule => ({
  step: 5000, baseDays, incrementDays, max: 100000, unit: "words",
});
const minutes = (baseDays: number, incrementDays = baseDays): DeliveryRule => ({
  step: 60, baseDays, incrementDays, max: 1200, unit: "minutes",
});
const pages = (step: number, baseDays: number, max: number): DeliveryRule => ({
  step, baseDays, incrementDays: baseDays, max, unit: "pages",
});
const designs = (step: number, baseDays: number, max: number): DeliveryRule => ({
  step, baseDays, incrementDays: baseDays, max, unit: "designs",
});

export const DELIVERY_RULES: Record<string, DeliveryRule> = {
  // A. Writing & Content
  "seo-blog-writing": words(3),
  "newsletter-writing": words(3),
  "speechwriting": words(3),
  "thought-leadership": words(3),
  "script-writing": words(3),
  "case-study-writing": words(3),
  "product-descriptions": words(3),

  // B. Translation
  "text-translation": words(3),
  "subtitling": minutes(3),
  "audio-translation": minutes(3),
  "document-translation": pages(10, 3, 500),
  "proofread-translated-document": pages(10, 3, 500),

  // D. Creative + Visual
  "presentation-design": { step: 20, baseDays: 3, incrementDays: 3, max: 200, unit: "slides" },

  // E. Research
  "market-research-summary": pages(20, 7, 200),
  "competitor-analysis": pages(20, 7, 200),
  "trend-reports": pages(20, 7, 200),

  // F. Audio / Video
  "video-summaries": minutes(3),
  "videos-to-blog-conversion": minutes(4, 3),
  "video-to-audio": minutes(3),
  "human-tts": words(3),

  // G. Document Formatting & Publishing
  "ebook-formatting": pages(100, 7, 1000),
  "article-to-pdf": pages(10, 3, 200),
  "proposal-doc-creation": pages(100, 7, 1000),

  // H. Content Structuring & Editing
  "policy-simplification": pages(20, 3, 500),
  "restructure-drafts": words(4),
  "readability-improvement": words(3),
  "tone-alignment": words(3),
  "executive-summaries": words(3),

  // I. Data to Story Conversion
  "survey-to-report": pages(50, 5, 500),
  "spreadsheet-narrative": pages(50, 5, 500),
  "research-insights-summary": pages(50, 5, 500),
  "key-findings-doc": pages(50, 5, 500),

  // J. Business Communication Support
  "business-email-writing": { step: 5, baseDays: 3, incrementDays: 3, max: 100, unit: "emails" },
  "refine-memos": words(2),
  "refine-meeting-summaries": words(2),
  "onboarding-docs": words(7),

  // K. Knowledge Packaging
  "guides-manuals": words(5),
  "how-to-docs": words(5),
  "faq-docs": words(4),
  "interview-to-article": words(4),

  // L. Art
  "artwork-creation": designs(2, 7, 100),
  "album-cover-art": designs(2, 7, 100),
  "nft-art-design": designs(2, 7, 100),
  "digital-illustration": designs(2, 7, 100),
  "brand-identity-design": designs(1, 7, 1),
  "typography-art-design": designs(2, 7, 100),
  "tattoo-design": designs(2, 7, 100),
  "graffiti": designs(2, 7, 100),
  "businesscarddesign": designs(1, 4, 100),
  "youtube-thumbnail-design": designs(1, 5, 100),
  "certificatedesign": designs(1, 4, 100),
};

export function getDeliveryRule(slug: string): DeliveryRule | null {
  return DELIVERY_RULES[slug] ?? null;
}

/** Delivery days for a given order size, falling back to the service default. */
export function deliveryDaysFor(slug: string, quantity: number, fallbackDays: number): number {
  const rule = getDeliveryRule(slug);
  if (!rule) return fallbackDays;
  const q = Math.max(1, Math.ceil(Number(quantity) || 0));
  const tiers = Math.max(1, Math.ceil(q / rule.step));
  return rule.baseDays + rule.incrementDays * (tiers - 1);
}

/** Returns an error message when the order size exceeds the maximum allowed. */
export function maxSizeError(slug: string, quantity: number): string | null {
  const rule = getDeliveryRule(slug);
  if (!rule) return null;
  if (Number(quantity) > rule.max) {
    return `Maximum order size for this task is ${rule.max.toLocaleString()} ${rule.unit}`;
  }
  return null;
}

/** The delivery date promised at checkout. Never changes, even after extensions. */
export function originalExpected(order: { created_at: string; delivery_days: number | null }): Date {
  const d = new Date(order.created_at);
  d.setDate(d.getDate() + Number(order.delivery_days ?? 0));
  return d;
}

/** Every extension recorded on an order, oldest first. */
export function extensionDates(order: { extensions?: unknown; extended_at?: string | null }): Date[] {
  const raw = Array.isArray((order as any).extensions) ? ((order as any).extensions as any[]) : [];
  const list = raw
    .map((e) => (e && typeof e === "object" ? e.until ?? e.at : e))
    .filter(Boolean)
    .map((v: string) => new Date(v));
  if (list.length === 0 && order.extended_at) list.push(new Date(order.extended_at));
  return list;
}
