import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { AppShell, useProfile } from "@/components/AppShell";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { computePrice, countWords, formatUsd, addBusinessDays, formatLongDate, UPLOADED_PAGES_SLUGS, type PricingModel } from "@/lib/pricing";
import { deliveryDaysFor, maxSizeError } from "@/lib/delivery";
import { createOrder } from "@/lib/orders.functions";
import { previewCoupon } from "@/lib/coupons.functions";
import { AgreeCheckbox, PolicyLink } from "@/components/PolicyLink";
import { useServerFn } from "@tanstack/react-start";
import { Clock, Wallet, X, RefreshCw, Eye, ArrowLeft } from "lucide-react";
import { LANGUAGES } from "@/lib/languages";
import { COUNTRIES } from "@/lib/countries";
import { FilePreviewDialog, type PreviewFile } from "@/components/FilePreviewDialog";
import { RichTextEditor, richTextToPlain } from "@/components/RichTextEditor";
import pdfWorkerUrl from "pdfjs-dist/legacy/build/pdf.worker.min.mjs?url";

import { saveDraft, deleteDraft, getDraft } from "@/lib/drafts";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";

// Per-slug extra selection fields (dropdowns) rendered alongside standard fields.
type ExtraSpec = { key: string; label: string; required: boolean; options: string[] };
const TRANSLATION_PAIR: ExtraSpec[] = [
  { key: "source_language", label: "Translate from", required: true, options: LANGUAGES },
  { key: "target_language", label: "Translate to", required: true, options: LANGUAGES },
];
const VIDEO_LANGUAGES = LANGUAGES.map((l) => `${l} Video`);
const SUBTITLE_LANGUAGES = LANGUAGES.map((l) => `${l} subtitles`);

const EXTRAS: Record<string, ExtraSpec[]> = {
  "text-translation": TRANSLATION_PAIR,
  "translation": TRANSLATION_PAIR,
  "audio-translation": TRANSLATION_PAIR,
  "document-translation": TRANSLATION_PAIR,
  "proofread-translated-document": TRANSLATION_PAIR,
  "audio-transcription": [
    { key: "audio_language", label: "Audio language", required: true, options: LANGUAGES },
  ],
  "Transcription": [
    { key: "audio_language", label: "Audio language", required: true, options: LANGUAGES },
  ],
  "subtitling": [
    { key: "video_language", label: "Video language", required: true, options: VIDEO_LANGUAGES },
    { key: "subtitle_language", label: "Desired subtitled language", required: true, options: SUBTITLE_LANGUAGES },
  ],
  "social-caption-hashtags": [
    { key: "platform_type", label: "Type of platform", required: true, options: ["Instagram","LinkedIn","TikTok","Facebook","X"] },
    { key: "post_format", label: "Post format", required: true, options: ["Post","Story","Carousel","Reel","Video","Thread"] },
  ],
  "social-captions": [
    { key: "platform_type", label: "Type of platform", required: true, options: ["Instagram","LinkedIn","TikTok","Facebook","X"] },
    { key: "post_format", label: "Post format", required: true, options: ["Post","Story","Carousel","Reel","Video","Thread"] },
  ],
  "ad-campaign-copy": [
    { key: "ad_platform", label: "Ad platform", required: true, options: ["Meta ads","Instagram ads","Facebook ads","Google ads","TikTok ads"] },
  ],
  "content-strategy-plan": [
    { key: "platform", label: "Platform", required: true, options: ["Instagram","TikTok","Threads","X"] },
    { key: "country_focus", label: "Country of focus", required: true, options: ["Global audience", ...COUNTRIES.map((c) => c.name)] },
  ],
  "human-tts": [
    { key: "voice_gender", label: "Voice", required: true, options: ["Male","Female"] },
  ],
};

export const Route = createFileRoute("/_authenticated/order/$slug")({
  head: ({ params }) => {
    const readable = params.slug.replace(/[-_]+/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
    const description = `Order ${readable} from Submit Tasks. Set your brief, see the price and delivery window before you pay, then track the work to delivery.`;
    return {
      meta: [
        { title: `Order ${readable} · Submit Tasks` },
        { name: "description", content: description },
        { property: "og:title", content: `Order ${readable} · Submit Tasks` },
        { property: "og:description", content: description },
        { property: "og:type", content: "product" },
        { name: "robots", content: "noindex" },
      ],
      scripts: [
        {
          type: "application/ld+json",
          children: JSON.stringify({
            "@context": "https://schema.org",
            "@type": "Service",
            name: readable,
            description,
            serviceType: readable,
            provider: { "@type": "Organization", name: "Submit Tasks" },
            termsOfService: "https://submit-joyful-tasks.lovable.app/legal/terms",
          }),
        },
      ],
    };
  },
  component: OrderPage,
});

// Every field the doc defines as a "standard order field".
type FieldKey =
  | "task_title" | "brief_instructions" | "length" | "input_text" | "dimensions_px"
  | "file_upload" | "audio_upload" | "image_upload"
  | "document_upload" | "video_upload" | "spreadsheet_upload";

const FIELD_LABEL: Record<FieldKey, string> = {
  task_title: "Task title",
  brief_instructions: "Brief description",
  length: "Length",
  input_text: "Input text",
  dimensions_px: "Dimensions",
  file_upload: "File upload",
  audio_upload: "Audio upload",
  image_upload: "Image upload",
  document_upload: "Document upload",
  video_upload: "Video upload",
  spreadsheet_upload: "Spreadsheet upload",
};


// Documents & general files: everything EXCEPT audio and video.
const DOC_ACCEPT = ".pdf,.doc,.docx,.txt,.rtf,.odt,.ppt,.pptx,.odp,.key,.pages,.xls,.xlsx,.csv,.ods,.numbers,.md,.markdown,.tex,.epub,.zip,.rar,.7z,.json,.xml,.yaml,.yml,image/*,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.ms-powerpoint,application/vnd.openxmlformats-officedocument.presentationml.presentation,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/*";
const UPLOAD_ACCEPT: Partial<Record<FieldKey, string>> = {
  file_upload: DOC_ACCEPT,
  audio_upload: "audio/*",
  image_upload: "image/*",
  document_upload: DOC_ACCEPT,
  video_upload: "video/*",
  spreadsheet_upload: DOC_ACCEPT,
};

const UPLOAD_FIELDS = new Set<FieldKey>([
  "file_upload","audio_upload","image_upload","document_upload","video_upload","spreadsheet_upload",
]);

// Services that derive their quantity from the page count of uploaded documents
// live in UPLOADED_PAGES_SLUGS (see @/lib/pricing).


type Attachment = { field: FieldKey; path: string; name: string; size: number; mime: string; durationMinutes?: number; pageCount?: number };

async function detectDurationMinutes(file: File, kind: "audio" | "video"): Promise<number | undefined> {
  return new Promise((resolve) => {
    try {
      const el = document.createElement(kind);
      el.preload = "metadata";
      const url = URL.createObjectURL(file);
      el.src = url;
      const cleanup = () => URL.revokeObjectURL(url);
      el.onloadedmetadata = () => {
        const secs = el.duration;
        cleanup();
        if (!isFinite(secs) || secs <= 0) return resolve(undefined);
        resolve(Math.ceil(secs / 60));
      };
      el.onerror = () => { cleanup(); resolve(undefined); };
    } catch { resolve(undefined); }
  });
}

async function detectPdfPageCount(file: File): Promise<number> {
  let documentTask: any;
  let pdfDocument: any;
  try {
    // The legacy browser build supports a wider range of mobile browsers while
    // using the exact same parser and worker version bundled with the app.
    const pdfjs: any = await import("pdfjs-dist/legacy/build/pdf.mjs");
    pdfjs.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;
    const data = new Uint8Array(await file.arrayBuffer());
    documentTask = pdfjs.getDocument({
      data,
      isEvalSupported: false,
      stopAtErrors: false,
      useWorkerFetch: false,
    });
    pdfDocument = await documentTask.promise;

    const totalPages = Number(pdfDocument.numPages);
    if (!Number.isSafeInteger(totalPages) || totalPages < 1) {
      throw new Error("PDF_PAGE_COUNT_UNAVAILABLE");
    }

    // numPages comes from PDF.js after it has parsed the document's page tree.
    // Do not require extractable text: scanned and image-based PDFs are valid.
    return totalPages;
  } catch (error: any) {
    if (error?.name === "PasswordException") {
      throw new Error("This PDF is password-protected and cannot be accepted. Remove the password or upload another document.");
    }
    if (error?.name === "InvalidPDFException") {
      throw new Error("This PDF is invalid or corrupted and cannot be accepted. Please upload another document.");
    }
    if (error instanceof Error && error.message.includes("cannot be accepted")) throw error;
    throw new Error("We could not verify this PDF's page count. Please try uploading it again.");
  } finally {
    if (pdfDocument) {
      try { await pdfDocument.destroy(); } catch { /* cleanup only */ }
    } else if (documentTask) {
      try { await documentTask.destroy(); } catch { /* cleanup only */ }
    }
  }
}

async function detectDocxPageCount(file: File): Promise<number | undefined> {
  try {
    const { unzipSync, strFromU8 } = await import("fflate");
    const buf = new Uint8Array(await file.arrayBuffer());
    const zip = unzipSync(buf, { filter: (f) => f.name === "docProps/app.xml" });
    const xml = zip["docProps/app.xml"];
    if (!xml) return undefined;
    const text = strFromU8(xml);
    const m = text.match(/<Pages>(\d+)<\/Pages>/);
    return m ? Math.max(1, parseInt(m[1], 10)) : undefined;
  } catch {
    return undefined;
  }
}

async function detectDocumentPageCount(file: File): Promise<number> {
  const name = file.name.toLowerCase();
  if (file.type === "application/pdf" || name.endsWith(".pdf")) return detectPdfPageCount(file);
  if (name.endsWith(".docx")) {
    const pages = await detectDocxPageCount(file);
    if (pages) return pages;
    throw new Error("We could not read the page count from this Word document. Please save it again or upload another document.");
  }
  throw new Error("Only PDF or Word (.docx) documents can be accepted for per-page pricing.");
}


function OrderPage() {
  const { slug } = Route.useParams();
  const navigate = useNavigate();
  const { data: profile } = useProfile();
  const create = useServerFn(createOrder);

  const { data: service, isLoading } = useQuery({
    queryKey: ["service", slug],
    queryFn: async () => {
      const { data, error } = await supabase.from("services").select("*").eq("slug", slug).maybeSingle();
      if (error) throw error;
      return data;
    },
  });

  const [title, setTitle] = useState("");
  const [brief, setBrief] = useState("");
  const [inputText, setInputText] = useState("");
  const [length, setLength] = useState<number>(0);
  
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [uploadingFields, setUploadingFields] = useState<FieldKey[]>([]);
  const isUploading = uploadingFields.length > 0;
  const [busy, setBusy] = useState(false);
  const [extras, setExtras] = useState<Record<string, string>>({});
  const [preview, setPreview] = useState<PreviewFile | null>(null);

  const [couponInput, setCouponInput] = useState("");
  const [applied, setApplied] = useState<{ code: string; discountType: string; discountValue: number; serverDiscount: number; baseSubtotal: number; minOrder: number } | null>(null);
  const [agreeOrder, setAgreeOrder] = useState(false);
  const [couponBusy, setCouponBusy] = useState(false);
  const [confirmPay, setConfirmPay] = useState(false);
  const previewCouponFn = useServerFn(previewCoupon);
  const hydrated = useRef(false);
  const uidRef = useRef<string | null>(null);
  const extrasSpec = EXTRAS[slug] ?? [];

  // Load tax config
  const { data: taxConfig } = useQuery({
    queryKey: ["tax_config"],
    queryFn: async () => {
      const { data } = await supabase.from("app_settings").select("value").eq("key", "tax_config").maybeSingle();
      return (data as any)?.value ?? null;
    },
  });

  // Hydrate from draft once.
  useEffect(() => {
    if (hydrated.current) return;
    const d = getDraft(slug);
    if (d) {
      setTitle(d.title || "");
      setBrief(d.brief || "");
      setInputText(d.inputText || "");
      setLength(Number(d.length) || 0);
      setExtras(d.extras || {});
      setAttachments((d.attachments || []) as Attachment[]);
    }
    hydrated.current = true;
  }, [slug]);

  // Auto-save draft.
  useEffect(() => {
    if (!hydrated.current) return;
    saveDraft({
      slug,
      serviceName: service?.name,
      category: service?.category,
      title, brief, inputText, length,
      extras,
      attachments,
      updatedAt: Date.now(),
      reason: "in_progress",
    });
  }, [slug, service?.name, service?.category, title, brief, inputText, length, extras, attachments]);

  async function previewAttachment(a: Attachment) {
    try {
      const { data, error } = await supabase.storage.from("order-uploads").createSignedUrl(a.path, 300);
      if (error || !data?.signedUrl) throw new Error(error?.message || "Cannot preview");
      setPreview({ url: data.signedUrl, name: a.name, mime: a.mime || "" });
    } catch (e: any) { toast.error(e?.message ?? "Preview failed"); }
  }


  const model = (service?.pricing_model ?? "per_project") as PricingModel;
  const required = ((service?.required_fields ?? []) as string[]) as FieldKey[];
  const optional = ((service?.optional_fields ?? []) as string[]) as FieldKey[];
  const allFields: FieldKey[] = useMemo(() => {
    // Preserve doc order: required first, then optional, but always include the standard 10.
    const seen = new Set<FieldKey>();
    const out: FieldKey[] = [];
    for (const f of [...required, ...optional]) if (!seen.has(f)) { seen.add(f); out.push(f); }
    return out;
  }, [service?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const isReq = (k: FieldKey) => required.includes(k);

  // For per_minute services, sum detected durations from all uploaded audio/video attachments (rounded up per file already).
  const detectedMinutes = useMemo(() => {
    if (model !== "per_minute") return 0;
    return attachments.reduce((sum, a) => sum + (a.durationMinutes ?? 0), 0);
  }, [attachments, model]);

  // For services priced per uploaded page: sum the detected page count of every uploaded document.
  const usesUploadedPages = !!service && UPLOADED_PAGES_SLUGS.has(service.slug);
  const PAGE_COUNT_FIELDS = new Set<FieldKey>(["document_upload", "file_upload", "spreadsheet_upload"]);
  const detectedPages = useMemo(() => {
    if (!usesUploadedPages) return 0;
    return attachments.reduce((sum, a) => sum + (PAGE_COUNT_FIELDS.has(a.field) ? (a.pageCount ?? 0) : 0), 0);
  }, [attachments, usesUploadedPages]); // eslint-disable-line react-hooks/exhaustive-deps


  const lengthRequired = required.includes("length" as FieldKey);
  const hasLengthField = allFields.includes("length" as FieldKey);
  const quantity = useMemo(() => {
    if (!service) return 0;
    if (model === "per_project") return 1;
    if (model === "per_minute") {
      // When the task is priced from an uploaded audio or video file, the detected
      // length is the only source of truth. Deleting the file must clear the price.
      const uploadDriven = required.some((f) => UPLOAD_FIELDS.has(f)) || attachments.length > 0;
      if (uploadDriven) return detectedMinutes;
      return hasLengthField ? Math.max(0, Math.round(length || 0)) : 1;
    }
    if (usesUploadedPages) return detectedPages;
    if (model === "per_word") {
      // If length is a required field, it is authoritative for pricing.
      if (lengthRequired) return Math.max(0, Math.round(length || 0));
      const w = countWords(richTextToPlain(inputText));
      if (w > 0) return w;
      if (!hasLengthField) return 1;
      return Math.max(0, Math.round(length || 0));
    }
    // per_page / per_slide / per_email / per_design: the customer supplies the amount
    // through the Length field. When the task has no Length field configured, the
    // unit price is charged once as a flat fee.
    if (!hasLengthField) return 1;
    return Math.max(0, Math.round(length || 0));
  }, [service, model, inputText, length, detectedMinutes, detectedPages, usesUploadedPages, lengthRequired, hasLengthField, attachments, required]);



  const subtotal = service ? computePrice(model, Number(service.unit_price), quantity) : 0;
  // A coupon stops applying the moment the live subtotal drops below its minimum.
  const couponBelowMinimum = !!applied && subtotal < applied.minOrder;
  // Recomputed from the live subtotal so a percentage coupon always tracks the current price.
  const discount = (() => {
    if (!applied || couponBelowMinimum) return 0;
    const type = String(applied.discountType ?? "").toLowerCase();
    const isPercent = type.startsWith("percent") || type === "%";
    let raw = isPercent ? (subtotal * applied.discountValue) / 100 : applied.discountValue;
    // Fall back to the server-computed discount when the local rule yields nothing.
    if (!(raw > 0) && applied.serverDiscount > 0) {
      raw = applied.baseSubtotal > 0 ? (applied.serverDiscount * subtotal) / applied.baseSubtotal : applied.serverDiscount;
    }
    return Math.round(Math.min(Math.max(raw, 0), subtotal) * 100) / 100;
  })();
  const taxable = Math.max(0, subtotal - discount);
  const taxRate = (() => {
    const t: any = taxConfig;
    if (!t || !t.enabled || !service) return 0;
    const appliesAll = t.applies_to_all_services !== false;
    const inServices = appliesAll || (Array.isArray(t.service_ids) && t.service_ids.includes(service.id));
    const countries: string[] | null = Array.isArray(t.countries) ? t.countries : null;
    const countryOk = !countries || countries.length === 0 || countries.includes("__all__") || (profile?.country && countries.includes(profile.country));
    if (!inServices || !countryOk) return 0;
    return Number(t.rate || 0);
  })();
  const taxAmount = Math.round(((taxable * taxRate) / 100) * 100) / 100;
  const price = Math.max(0, Math.round((taxable + taxAmount) * 100) / 100);
  const balance = Number(profile?.wallet_balance ?? 0);
  const canAfford = price > 0 && balance >= price;
  const deliveryDays = service ? deliveryDaysFor(service.slug, quantity, service.delivery_days) : 0;
  const sizeError = service ? maxSizeError(service.slug, quantity) : null;
  const expected = service ? addBusinessDays(new Date(), deliveryDays) : null;

  // Everything the order still needs before it can be paid for. The pay button
  // stays inactive while this has entries, while a file is still uploading, or
  // while the price has not been worked out yet.
  const missing = useMemo(() => {
    const out: string[] = [];
    for (const f of required) {
      if (f === "task_title" && !title.trim()) out.push(FIELD_LABEL.task_title);
      if (f === "brief_instructions" && !brief.trim()) out.push(FIELD_LABEL.brief_instructions);
      if (f === "input_text" && !richTextToPlain(inputText).trim()) out.push(FIELD_LABEL.input_text);
      if (f === "length" && !(length > 0) && model !== "per_minute" && !usesUploadedPages) out.push("Length");
      if (f === "dimensions_px" && !(Number(extras.dimension_height) > 0 && Number(extras.dimension_width) > 0)) out.push("Dimensions");
      if (UPLOAD_FIELDS.has(f) && !attachments.some((a) => a.field === f)) out.push(FIELD_LABEL[f]);
    }
    for (const e of extrasSpec) if (e.required && !extras[e.key]) out.push(e.label);
    return out;
  }, [required, extrasSpec, title, brief, inputText, length, extras, attachments, model, usesUploadedPages]);

  const readyToPay = missing.length === 0 && !isUploading && price > 0 && !sizeError && agreeOrder;

  async function applyCoupon() {
    if (!service || !couponInput.trim()) return;
    setCouponBusy(true);
    try {
      const r: any = await previewCouponFn({
        data: { code: couponInput.trim(), serviceId: service.id, subtotal: Math.round(subtotal * 100) / 100 },
      });
      if (!r || r.ok === false) {
        setApplied(null);
        toast.error(r?.error ?? "Invalid coupon");
        return;
      }
      setApplied({
        code: r.code,
        discountType: r.discount_type,
        discountValue: Number(r.discount_value),
        serverDiscount: Number(r.discount ?? 0),
        baseSubtotal: Math.round(subtotal * 100) / 100,
        minOrder: Number(r.min_order_amount ?? 0),
      });
      toast.success(`Coupon ${r.code} applied`);
    } catch (e: any) {
      setApplied(null);
      toast.error(e?.message ?? "Invalid coupon");
    } finally { setCouponBusy(false); }
  }

  // Brand assets on the graphic design task is the only field that takes more
  // than one file. Everywhere else a field holds exactly one file.
  function maxFilesFor(field: FieldKey) {
    return service?.slug === "social-graphic-design" && field === "image_upload" ? 5 : 1;
  }

  async function currentUserId() {
    if (uidRef.current) return uidRef.current;
    const { data } = await supabase.auth.getSession();
    const uid = data.session?.user?.id;
    if (!uid) throw new Error("Not signed in");
    uidRef.current = uid;
    return uid;
  }

  async function upload(field: FieldKey, file: File, replaceIndex?: number) {
    if (!service) return;
    const limit = maxFilesFor(field);

    // On a replace, drop the old file from the summary immediately so the price
    // never keeps showing a file the user has already swapped out.
    let previousPath: string | null = null;
    if (replaceIndex !== undefined) {
      previousPath = attachments[replaceIndex]?.path ?? null;
      setAttachments((current) => current.filter((_, i) => i !== replaceIndex));
    } else if (attachments.filter((a) => a.field === field).length >= limit) {
      toast.error(limit === 1
        ? "Only one file can be uploaded in this field. Replace or delete the current file first."
        : `You can upload up to ${limit} files here.`);
      return;
    }

    setUploadingFields((current) => [...current, field]);
    try {
      const detect = (async () => {
        if (field === "audio_upload") return { durationMinutes: await detectDurationMinutes(file, "audio") };
        if (field === "video_upload") return { durationMinutes: await detectDurationMinutes(file, "video") };
        if (
          UPLOADED_PAGES_SLUGS.has(service.slug) &&
          (field === "document_upload" || field === "file_upload" || field === "spreadsheet_upload")
        ) {
          return { pageCount: await detectDocumentPageCount(file) };
        }
        return {};
      })();

      const uid = await currentUserId();
      const safe = file.name.replace(/[^\w.\-]+/g, "_");
      const path = `${uid}/${service.slug}/${Date.now()}-${safe}`;

      // Reading the file and sending it run at the same time, so the price check
      // never waits for the network and the upload never waits for the check.
      const [meta] = await Promise.all([
        detect,
        supabase.storage
          .from("order-uploads")
          .upload(path, file, { upsert: false, cacheControl: "3600", contentType: file.type || undefined })
          .then(({ error }) => { if (error) throw error; }),
      ]);

      setAttachments((current) => [
        ...current,
        { field, path, name: file.name, size: file.size, mime: file.type || "", ...meta },
      ]);
    } catch (e: any) {
      toast.error(e?.message ?? "Upload failed");
    } finally {
      setUploadingFields((current) => {
        const next = [...current];
        const at = next.indexOf(field);
        if (at >= 0) next.splice(at, 1);
        return next;
      });
      if (previousPath) supabase.storage.from("order-uploads").remove([previousPath]).catch(() => {});
    }
  }

  async function removeAttachment(idx: number) {
    const a = attachments[idx];
    if (!a) return;
    setAttachments((cur) => cur.filter((_, i) => i !== idx));
    supabase.storage.from("order-uploads").remove([a.path]).catch(() => {});
  }

  async function replaceAttachment(idx: number, file: File) {
    const a = attachments[idx];
    if (!a) return;
    await upload(a.field, file, idx);
  }

  async function submit() {
    if (!service) return;
    // Enforce required fields.
    for (const f of required) {
      if (f === "task_title" && !title.trim()) return toast.error("Task title is required");
      if (f === "brief_instructions" && !brief.trim()) return toast.error("Brief instructions are required");
      if (f === "input_text" && !richTextToPlain(inputText).trim()) return toast.error("Input text is required");
      if (f === "length" && !(length > 0) && model !== "per_minute" && !usesUploadedPages) return toast.error("Please enter a length / quantity");
      if (f === "dimensions_px" && !(Number(extras.dimension_height) > 0 && Number(extras.dimension_width) > 0)) {
        return toast.error("Please enter both height and width in pixels");
      }
      if (UPLOAD_FIELDS.has(f) && !attachments.some((a) => a.field === f)) {
        return toast.error(`${FIELD_LABEL[f]} is required`);
      }
    }
    for (const e of extrasSpec) {
      if (e.required && !extras[e.key]) return toast.error(`${e.label} is required`);
    }
    if (sizeError) return toast.error(sizeError);
    if (price <= 0) return toast.error("Enter enough content to calculate a price");
    if (!canAfford) {
      // Persist as an insufficient-funds draft; user can top up and resume.
      saveDraft({
        slug, serviceName: service.name, category: service.category,
        title, brief, inputText, length, extras, attachments,
        updatedAt: Date.now(), reason: "insufficient_funds",
      });
      return toast.error("Insufficient wallet balance, saved to Drafts");
    }

    // Prepend extras selections into brief so the writer sees them.
    const prefixLines = extrasSpec
      .map((e) => extras[e.key] ? `${e.label}: ${extras[e.key]}` : null)
      .filter(Boolean) as string[];
    if (Number(extras.dimension_height) > 0 || Number(extras.dimension_width) > 0) {
      prefixLines.push(`Dimensions: ${extras.dimension_width || "?"} x ${extras.dimension_height || "?"} px (width x height)`);
    }
    const extrasPrefix = prefixLines.join("\n");
    const finalBrief = extrasPrefix ? `${extrasPrefix}\n\n${brief}` : brief;


    setBusy(true);
    try {
      const res = await create({ data: {
        serviceId: service.id,
        title: title.trim(),
        brief: finalBrief,
        inputText,
        length: length || undefined,
        quantity: model === "per_project" ? 1 : quantity,
        attachments,
        couponCode: applied?.code ?? null,
      }});
      deleteDraft(slug);
      toast.success(`Order ${res.orderCode} placed`);
      navigate({ to: "/order-success/$id", params: { id: res.orderId } });
    } catch (e: any) {
      // Keep draft so the user doesn't lose their work.
      saveDraft({
        slug, serviceName: service.name, category: service.category,
        title, brief, inputText, length, extras, attachments,
        updatedAt: Date.now(), reason: "insufficient_funds",
      });
      toast.error(e?.message ?? "Could not place order");
    } finally { setBusy(false); }
  }

  if (isLoading) return <AppShell><p className="text-muted-foreground">Loading…</p></AppShell>;
  if (!service) return <AppShell><p>Service not found. <Link to="/services" className="underline">Back to services</Link></p></AppShell>;

  return (
    <AppShell>
      <Button variant="ghost" size="sm" onClick={() => navigate({ to: "/services" })} className="mb-3 -ml-2 gap-1">
        <ArrowLeft className="h-4 w-4" /> Back to services
      </Button>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <p className="text-xs uppercase tracking-wide text-muted-foreground">{service.category}</p>
          <h1 className="font-display text-4xl">{service.name}</h1>
          <p className="mt-2 text-muted-foreground max-w-xl">{service.description}</p>
        </div>
        <div className="text-right text-sm">
          <p className="inline-flex items-center gap-1 text-muted-foreground"><Clock className="h-3 w-3" /> {deliveryDays} day delivery</p>
        </div>
      </div>

      <div className="mt-8 grid gap-6 lg:grid-cols-[1fr_320px]">
        <Card className="p-6 space-y-5">
          {allFields.map((f) => (
            <div key={f} className="space-y-5">
              <FieldInput
                field={f}
                slug={service.slug}
                required={isReq(f)}
                model={model}
                title={title} setTitle={setTitle}
                brief={brief} setBrief={setBrief}
                inputText={inputText} setInputText={setInputText}
                length={length} setLength={setLength}
                extras={extras} setExtras={setExtras}

                detectedMinutes={detectedMinutes}
                detectedPages={detectedPages}
                usesUploadedPages={usesUploadedPages}
                attachments={attachments}
                maxFiles={maxFilesFor(f)}
                onUpload={upload}
                onRemove={removeAttachment}
                onReplace={replaceAttachment}
                onPreview={previewAttachment}
                uploading={uploadingFields.includes(f)}
              />
              {/* Selection fields sit directly under the brief description. */}
              {f === "brief_instructions" && extrasSpec.map((e) => (
                <div key={e.key}>
                  <Label htmlFor={`x_${e.key}`}>{e.label}{e.required ? " *" : ""}</Label>
                  <select
                    id={`x_${e.key}`}
                    value={extras[e.key] ?? ""}
                    onChange={(ev) => setExtras((x) => ({ ...x, [e.key]: ev.target.value }))}
                    className="mt-1 block w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                  >
                    <option value="">Select {e.label.toLowerCase()}…</option>
                    {e.options.map((opt) => <option key={opt} value={opt}>{opt}</option>)}
                  </select>
                </div>
              ))}
            </div>
          ))}
          {!allFields.includes("brief_instructions") && extrasSpec.map((e) => (
            <div key={e.key}>
              <Label htmlFor={`x_${e.key}`}>{e.label}{e.required ? " *" : ""}</Label>
              <select
                id={`x_${e.key}`}
                value={extras[e.key] ?? ""}
                onChange={(ev) => setExtras((x) => ({ ...x, [e.key]: ev.target.value }))}
                className="mt-1 block w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
              >
                <option value="">Select {e.label.toLowerCase()}…</option>
                {e.options.map((opt) => <option key={opt} value={opt}>{opt}</option>)}
              </select>
            </div>
          ))}


        </Card>

        <aside className="space-y-3">
          <Card className="p-5 space-y-3">
            <h3 className="font-display text-xl">Order Summary</h3>
            <Row k="Service" v={service.name} />
            {model !== "per_project" && <Row k="Quantity" v={quantity.toLocaleString()} />}
            <Row k="Subtotal" v={formatUsd(subtotal)} />

            <div className="pt-2">
              <Label htmlFor="coupon" className="text-xs">Coupon code</Label>
              <div className="mt-1 flex gap-2">
                <Input id="coupon" value={couponInput} onChange={(e) => setCouponInput(e.target.value.toUpperCase())} placeholder="" disabled={!!applied} />
                {applied ? (
                  <Button variant="outline" size="sm" onClick={() => { setApplied(null); setCouponInput(""); }}>Remove</Button>
                ) : (
                  <Button variant="outline" size="sm" onClick={applyCoupon} disabled={couponBusy || !couponInput.trim() || subtotal <= 0}>
                    {couponBusy ? "Applying" : "Apply"}
                  </Button>
                )}
              </div>
              {applied && !couponBelowMinimum && <p className="mt-1 text-xs text-green-600">{applied.code} applied</p>}
              {couponBelowMinimum && (
                <p className="mt-1 text-xs text-destructive">
                  {applied?.code} needs a minimum order of {formatUsd(applied?.minOrder ?? 0)}, so it no longer applies to this order.
                </p>
              )}
            </div>

            {discount > 0 && <Row k="Discount" v={`- ${formatUsd(discount)}`} />}
            {taxAmount > 0 && (
              <Row
                k={`${(taxConfig as any)?.name || "Tax"} (${taxRate}%)`}
                v={formatUsd(taxAmount)}
              />
            )}
            <div className="border-t border-border pt-3">
              <div className="flex justify-between pt-2 text-lg font-display">
                <span>Total</span>
                <span>{isUploading ? "Calculating…" : price > 0 ? formatUsd(price) : "—"}</span>
              </div>
            </div>
            {sizeError && <p className="text-xs text-destructive">{sizeError}</p>}
            <div className="text-xs text-muted-foreground">
              Delivery: {deliveryDays} days · Expected {formatLongDate(expected)}
            </div>
          </Card>
          <Card className={`p-4 text-sm flex items-center justify-between ${canAfford ? "" : "border-destructive/60"}`}>
            <div className="flex items-center gap-2"><Wallet className="h-4 w-4" /> Wallet</div>
            <div className={canAfford ? "" : "text-destructive font-medium"}>{formatUsd(balance)}</div>
          </Card>
          {!canAfford && price > 0 && (
            <Link to="/wallet"><Button variant="outline" className="w-full">Add funds</Button></Link>
          )}
          <div className="rounded-lg border border-border p-3">
            <AgreeCheckbox id="agree-order" checked={agreeOrder} onChange={setAgreeOrder}>
              I have read and agree to the applicable{" "}
              <PolicyLink slug="terms" label="Order Policies and Terms" />.
            </AgreeCheckbox>
          </div>
          <Button className="w-full" onClick={() => setConfirmPay(true)} disabled={busy || !readyToPay}>
            {busy
              ? "Placing order…"
              : isUploading
                ? "Waiting for upload…"
                : price > 0
                  ? `Pay ${formatUsd(price)} & submit`
                  : "Pay & submit"}
          </Button>
          {!busy && !readyToPay && (
            <p className="text-xs text-muted-foreground">
              {isUploading
                ? "Your file is still uploading. The price will update once it finishes."
                : missing.length > 0
                  ? `Still needed: ${missing.join(", ")}.`
                  : sizeError
                    ? sizeError
                    : price <= 0
                      ? "Add the required details so the price can be worked out."
                      : "Tick the box above to continue."}
            </p>
          )}
          <AlertDialog open={confirmPay} onOpenChange={setConfirmPay}>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Confirm order</AlertDialogTitle>
                <AlertDialogDescription>
                  Pay {formatUsd(price)} from your wallet and submit this order?
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>No</AlertDialogCancel>
                <AlertDialogAction onClick={(e: any) => { e.preventDefault(); setConfirmPay(false); submit(); }}>Yes, pay & submit</AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
          
        </aside>
      </div>
      <FilePreviewDialog file={preview} onClose={() => setPreview(null)} />
    </AppShell>
  );
}

function Remaining(_props: { text: string; min: number }) {
  return null;
}

function FieldInput(props: {
  field: FieldKey; slug: string; required: boolean; model: PricingModel;
  title: string; setTitle: (v: string) => void;
  brief: string; setBrief: (v: string) => void;
  inputText: string; setInputText: (v: string) => void;
  length: number; setLength: (v: number) => void;
  extras: Record<string, string>; setExtras: (fn: any) => void;
  detectedMinutes: number;
  detectedPages: number;
  usesUploadedPages: boolean;
  attachments: Attachment[];
  maxFiles: number;
  onUpload: (f: FieldKey, file: File) => void;
  onRemove: (idx: number) => void;
  onReplace: (idx: number, file: File) => void;
  onPreview: (a: Attachment) => void;
  uploading: boolean;
}) {

  const { field: f, required, slug } = props;
  // Custom labels per (slug, field)
  const customLabel =
    (slug === "social-graphic-design" && f === "image_upload")
      ? "Brand assets"
      : (f === "length"
          ? (props.model === "per_slide" ? "Number of slides"
            : props.model === "per_page" ? "Number of pages"
            : props.model === "per_email" ? "Number of emails"
            : props.model === "per_design" ? "Number of designs"
            : "Length")
          : FIELD_LABEL[f]);
  const label = customLabel + (required ? " *" : " (optional)");

  // Auto-detected minutes: hide the length input entirely for per_minute services.
  if (f === "length" && props.model === "per_minute") return null;
  // Page count comes from the uploaded file, never from a typed number.
  if (f === "length" && props.usesUploadedPages) return null;


  if (f === "task_title") {
    const MAX = 200;
    return (
      <div>
        <div className="flex items-center justify-between gap-2">
          <Label htmlFor="f_title">{label}</Label>
          <Remaining text={props.title} min={required ? 1 : 0} />
        </div>
        <Input id="f_title" maxLength={MAX} value={props.title} onChange={(e) => props.setTitle(e.target.value)} placeholder="Short project title" />
      </div>
    );
  }
  if (f === "brief_instructions") {
    const MAX = 5000;
    return (
      <div>
        <div className="flex items-center justify-between gap-2">
          <Label htmlFor="f_brief">{label}</Label>
          <Remaining text={props.brief} min={required ? 1 : 0} />
        </div>
        <Textarea id="f_brief" maxLength={MAX} rows={4} value={props.brief} onChange={(e) => props.setBrief(e.target.value)} placeholder="Talk about your task brief, what you want, tone, audience, goals and reference." />
      </div>
    );
  }
  if (f === "input_text") {
    return (
      <div>
        <div className="flex items-center justify-between gap-2">
          <Label htmlFor="f_txt">{label}</Label>
          <Remaining text={richTextToPlain(props.inputText)} min={required ? 1 : 0} />
        </div>
        <RichTextEditor
          id="f_txt"
          value={props.inputText}
          onChange={props.setInputText}
          placeholder="Copy and paste your text here"
          autoSaveKey="customer-order-input"
        />
      </div>
    );
  }
  if (f === "length") {
    return (
      <div>
        <Label htmlFor="f_len">{label}</Label>
        <Input id="f_len" type="number" min={0} value={props.length || ""} onChange={(e) => props.setLength(Number(e.target.value))} />
      </div>
    );
  }
  if (f === "dimensions_px") {
    const set = (k: string, v: string) => props.setExtras((x: any) => ({ ...x, [k]: v }));
    return (
      <div>
        <Label>{label}</Label>
        <div className="mt-1 grid gap-3 sm:grid-cols-2">
          <div>
            <Label htmlFor="f_dim_h" className="text-xs text-muted-foreground">Height (px)</Label>
            <Input id="f_dim_h" type="number" min={1} value={props.extras.dimension_height ?? ""} onChange={(e) => set("dimension_height", e.target.value)} placeholder="1080" />
          </div>
          <div>
            <Label htmlFor="f_dim_w" className="text-xs text-muted-foreground">Width (px)</Label>
            <Input id="f_dim_w" type="number" min={1} value={props.extras.dimension_width ?? ""} onChange={(e) => set("dimension_width", e.target.value)} placeholder="1080" />
          </div>
        </div>
      </div>
    );
  }

  // Upload fields
  const mine = props.attachments.map((a, i) => ({ a, i })).filter(({ a }) => a.field === f);
  
  const isPdfPagesUpload =
    props.usesUploadedPages && (f === "document_upload" || f === "file_upload" || f === "spreadsheet_upload");
  const accept = isPdfPagesUpload ? ".pdf,.doc,.docx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document" : (UPLOAD_ACCEPT[f] ?? "");
  const maxFiles = props.maxFiles ?? 1;
  const isBrandAssets = slug === "social-graphic-design" && f === "image_upload";
  const canAddMore = mine.length < maxFiles;
  return (
    <div>
      <div className="flex flex-wrap items-center gap-2">
        <Label>{label}</Label>
        {props.uploading && (
          <span className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2 py-0.5 text-[11px] font-medium text-primary">
            Uploading
          </span>
        )}
      </div>
      {isBrandAssets && (
        <p className="mt-1 text-xs text-muted-foreground">
          Upload your logo, brand guidelines, fonts, colours, or other assets you would like us to use. Up to {maxFiles} files.
        </p>
      )}
      {canAddMore && (
        <input
          type="file"
          accept={accept}
          multiple={maxFiles > 1}
          disabled={props.uploading}
          onChange={(e) => {
            const files = Array.from(e.target.files ?? []).slice(0, maxFiles - mine.length);
            files.forEach((file) => props.onUpload(f, file));
            e.currentTarget.value = "";
          }}
          className="mt-1 block w-full text-sm file:mr-3 file:rounded-md file:border-0 file:bg-secondary file:px-3 file:py-1.5 file:text-sm file:font-medium disabled:opacity-50"
        />
      )}
      {isPdfPagesUpload && canAddMore && (
        <p className="mt-1 text-xs text-muted-foreground">Upload a PDF or Word file.</p>
      )}
      {props.uploading && <p className="mt-1 text-xs text-muted-foreground">Uploading, the price updates when this finishes.</p>}


      {mine.length > 0 && (
        <ul className="mt-2 space-y-1">
          {mine.map(({ a, i }) => (
            <li key={a.path} className="flex items-center justify-between gap-2 rounded border border-border bg-secondary/50 px-2 py-1 text-xs">
              <span className="break-words min-w-0 flex-1">{a.name} <span className="text-muted-foreground">· {(a.size / 1024).toFixed(0)} KB{a.durationMinutes ? ` · ${a.durationMinutes} min` : ""}{a.pageCount ? ` · ${a.pageCount} page${a.pageCount === 1 ? "" : "s"}` : ""}</span></span>
              <div className="flex shrink-0 items-center gap-2">
                <button type="button" onClick={() => props.onPreview(a)} className="inline-flex items-center gap-1 text-primary hover:underline" aria-label="Preview file">
                  <Eye className="h-3 w-3" /> Preview
                </button>
                <label className="inline-flex items-center gap-1 cursor-pointer text-primary hover:underline">
                  <RefreshCw className="h-3 w-3" /> Replace
                  <input
                    type="file"
                    accept={accept}
                    className="hidden"
                    onChange={(e) => { const file = e.target.files?.[0]; if (file) props.onReplace(i, file); e.currentTarget.value = ""; }}
                  />
                </label>
                <button type="button" onClick={() => props.onRemove(i)} className="text-destructive hover:text-destructive/80 inline-flex items-center gap-1" aria-label="Delete file"><X className="h-3 w-3" /> Delete</button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Row({ k, v }: { k: string; v: React.ReactNode }) {
  return <div className="flex justify-between text-sm"><span className="text-muted-foreground">{k}</span><span>{v}</span></div>;
}
