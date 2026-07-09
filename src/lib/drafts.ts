// Drafts stored in localStorage — one entry per slug.
const KEY = "st_drafts_v1";

export type Draft = {
  slug: string;
  serviceName?: string;
  category?: string;
  title: string;
  brief: string;
  inputText: string;
  length: number;
  extras: Record<string, string>;
  attachments: Array<{ field: string; path: string; name: string; size: number; mime: string; durationMinutes?: number; pageCount?: number }>;
  updatedAt: number;
  reason?: "in_progress" | "insufficient_funds";
};

function read(): Record<string, Draft> {
  if (typeof window === "undefined") return {};
  try { return JSON.parse(localStorage.getItem(KEY) || "{}") as Record<string, Draft>; }
  catch { return {}; }
}

function write(all: Record<string, Draft>) {
  if (typeof window === "undefined") return;
  localStorage.setItem(KEY, JSON.stringify(all));
  window.dispatchEvent(new Event("drafts-changed"));
}

export function hasContent(d: Omit<Draft, "slug" | "updatedAt">): boolean {
  return !!(
    d.title?.trim() ||
    d.brief?.trim() ||
    d.inputText?.trim() ||
    (d.length && d.length > 0) ||
    (d.attachments && d.attachments.length > 0) ||
    Object.values(d.extras || {}).some((v) => v)
  );
}

export function saveDraft(d: Draft) {
  const all = read();
  if (!hasContent(d)) { delete all[d.slug]; write(all); return; }
  all[d.slug] = d;
  write(all);
}

export function deleteDraft(slug: string) {
  const all = read();
  delete all[slug];
  write(all);
}

export function getDraft(slug: string): Draft | undefined {
  return read()[slug];
}

export function listDrafts(): Draft[] {
  return Object.values(read()).sort((a, b) => b.updatedAt - a.updatedAt);
}
