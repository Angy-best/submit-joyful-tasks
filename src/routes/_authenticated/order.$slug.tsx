import { sourceFor, serviceQuantity, serviceDays, serviceSizeError, selectedPages } from "@/lib/service-rules";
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
import { Upload as TusUpload } from "tus-js-client";

import { saveDraft, deleteDraft, getDraft } from "@/lib/drafts";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";

// Per-service selection fields rendered directly after the brief.
type ExtraSpec = { key: string; label: string; required: boolean; options: string[]; resetKeys?: string[] };
const TRANSLATION_PAIR: ExtraSpec[] = [
  { key: "source_language", label: "Translate from", required: true, options: LANGUAGES },
  { key: "target_language", label: "Translate to", required: true, options: LANGUAGES },
];
const VIDEO_LANGUAGES = LANGUAGES.map((language) => `${language} Video`);
const SUBTITLE_LANGUAGES = LANGUAGES.map((language) => `${language} subtitles`);
const SOCIAL_PLATFORMS = ["Instagram", "Facebook", "LinkedIn", "X (Twitter)", "Pinterest", "YouTube"];
const GRAPHIC_FORMATS: Record<string, string[]> = {
  Instagram: ["Post | Square | 1080 × 1080 px", "Post | Portrait | 1080 × 1350 px", "Post | Landscape | 1080 × 566 px", "Carousel | 1080 × 1080 px", "Story | 1080 × 1920 px", "Reel | 1080 × 1920 px", "Reel Cover | 1080 × 1920 px", "Custom field"],
  Facebook: ["Post | Square | 1080 × 1080 px", "Post | Portrait | 1080 × 1350 px", "Post | Landscape | 1200 × 630 px", "Story | 1080 × 1920 px", "Cover/Banner | 1640 × 856 px", "Event Cover | 1920 × 1005 px", "Custom field"],
  LinkedIn: ["Post | Square | 1200 × 1200 px", "Post | Landscape | 1200 × 627 px", "Post | Portrait | 1080 × 1350 px", "Article Cover | 1200 × 644 px", "Company Banner | 1128 × 191 px", "Personal Profile Banner | 1584 × 396 px", "Custom field"],
  Pinterest: ["Standard Pin | 1000 × 1500 px", "Square Pin | 1000 × 1000 px", "Long Pin | 1000 × 2100 px", "Idea Pin | 1080 × 1920 px", "Custom field"],
  "X (Twitter)": ["Post | Landscape | 1600 × 900 px", "Post | Square | 1080 × 1080 px", "Post | Portrait | 1080 × 1350 px", "Header/Banner | 1500 × 500 px", "Custom field"],
  YouTube: ["Video Thumbnail | 1280 × 720 px", "Community Post | 1080 × 1080 px", "Shorts Thumbnail | 1080 × 1920 px", "Channel Banner | 2560 × 1440 px", "Custom field"],
};
const CAPTION_FORMATS: Record<string, string[]> = {
  Instagram: ["Post", "Carousel", "Story", "Reel"], Facebook: ["Post", "Story", "Reel"],
  LinkedIn: ["Post", "Article", "Document/Carousel"], "X (Twitter)": ["Post", "Thread"],
  Pinterest: ["Pin", "Video Pin"], YouTube: ["Video", "Shorts", "Community Post"],
};
const AD_FORMATS: Record<string, string[]> = {
  Instagram: ["Single Image Ad", "Video Ad", "Carousel Ad", "Story Ad", "Reel Ad"],
  Facebook: ["Single Image Ad", "Video Ad", "Carousel Ad", "Story Ad", "Reel Ad"],
  LinkedIn: ["Single Image Ad", "Carousel Ad", "Video Ad", "Document Ad", "Text Ad"],
  "X (Twitter)": ["Promoted Post", "Image Ad", "Video Ad", "Carousel Ad"],
  Pinterest: ["Standard Pin Ad", "Video Ad", "Carousel Ad", "Shopping Ad"],
  YouTube: ["Skippable In-stream Ad", "Non-skippable In-stream Ad", "In-feed Video Ad", "Shorts Ad"],
  TikTok: ["In-feed Ad", "Spark Ad", "TopView Ad", "Video Shopping Ad"],
  "Google Ads": ["Search Ad", "Display Ad", "Performance Max"],
};
const SIZE_SPECS: Record<string, ExtraSpec> = {
  "presentation-design": { key: "output_size", label: "Dimensions", required: true, options: ["Widescreen 16:9 (1920 × 1080 px)", "Standard 4:3 (1024 × 768 px)", "Custom (in px)"] },
  "ebook-formatting": { key: "output_size", label: "Dimensions", required: true, options: ["6 × 9in | Standard", "5.5 × 8.5in", "A5 | 148 × 210mm", "US Letter | 8.5 × 11in", "Square | 8 × 5in", "Custom Size"] },
  "proposal-doc-creation": { key: "output_size", label: "Dimensions", required: true, options: ["A4 | 210 × 297mm", "US Letter | 8.5 × 11in", "A5 | 148 × 210mm", "US Legal | 8.5 × 14in", "Custom Size"] },
  "document-formatting": { key: "output_size", label: "Dimensions", required: true, options: ["A4 | 210 × 297mm", "US Letter | 8.5 × 11in", "A5 | 148 × 210mm", "US Legal | 8.5 × 14in", "Custom Size"] },
  businesscarddesign: { key: "output_size", label: "Dimensions", required: true, options: ["US/Canada | 3.5 × 2in", "UK/Europe | 85 × 55mm", "Custom Size"] },
  "business-card-design": { key: "output_size", label: "Dimensions", required: true, options: ["US/Canada | 3.5 × 2in", "UK/Europe | 85 × 55mm", "Custom Size"] },
  "tattoo-design": { key: "output_size", label: "Tattoo size", required: true, options: ["Small", "Medium", "Large", "Custom Size"] },
};

function extraSpecsFor(slug: string, values: Record<string, string>): ExtraSpec[] {
  if (["text-translation", "translation", "audio-translation", "document-translation", "proofread-translated-document"].includes(slug)) return TRANSLATION_PAIR;
  if (["audio-transcription", "transcription"].includes(slug)) return [{ key: "audio_language", label: "Audio language", required: true, options: LANGUAGES }];
  if (slug === "subtitling") return [
    { key: "video_language", label: "Video language", required: true, options: VIDEO_LANGUAGES },
    { key: "subtitle_language", label: "Desired subtitled language", required: true, options: SUBTITLE_LANGUAGES },
  ];
  if (["social-caption-hashtags", "social-captions"].includes(slug)) return [
    { key: "platform_type", label: "Platform", required: true, options: SOCIAL_PLATFORMS, resetKeys: ["post_format"] },
    { key: "post_format", label: "Post format", required: true, options: CAPTION_FORMATS[values.platform_type] ?? [] },
  ];
  if (slug === "ad-campaign-copy") return [
    { key: "ad_platform", label: "Platform", required: true, options: [...SOCIAL_PLATFORMS, "TikTok", "Google Ads"], resetKeys: ["ad_format"] },
    { key: "ad_format", label: "Ad format", required: true, options: AD_FORMATS[values.ad_platform] ?? [] },
  ];
  if (slug === "social-graphic-design") return [
    { key: "graphic_platform", label: "Platform", required: true, options: SOCIAL_PLATFORMS, resetKeys: ["graphic_format", "dimension_width", "dimension_height"] },
    { key: "graphic_format", label: "Format and dimensions", required: true, options: GRAPHIC_FORMATS[values.graphic_platform] ?? [], resetKeys: ["dimension_width", "dimension_height"] },
  ];
  if (slug === "content-strategy-plan") return [
    { key: "plan_duration", label: "Plan duration", required: true, options: ["1 month plan", "2 months plan", "3 months plan", "4 months plan", "5 months plan", "6 months plan"] },
    { key: "platform", label: "Platform", required: true, options: ["Instagram", "TikTok", "Threads", "X (Twitter)"] },
    { key: "country_focus", label: "Country of focus", required: true, options: ["Global audience", ...COUNTRIES.map((country) => country.name)] },
  ];
  if (slug === "human-tts") return [{ key: "voice_gender", label: "Voice", required: true, options: ["Male", "Female"] }];
  return SIZE_SPECS[slug] ? [SIZE_SPECS[slug]] : [];
}

function needsCustomSize(slug: string, values: Record<string, string>) {
  if (slug === "social-graphic-design") return values.graphic_format === "Custom field";
  return Boolean(SIZE_SPECS[slug] && (values.output_size ?? "").toLowerCase().startsWith("custom"));
}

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

async function detectDurationMinutes(file: File, kind: "audio" | "video"): Promise<number> {
  return new Promise((resolve, reject) => {
    const element = document.createElement(kind);
    const url = URL.createObjectURL(file);
    let settled = false;
    const finish = (seconds?: number) => {
      if (settled) return;
      if (seconds && Number.isFinite(seconds) && seconds > 0) {
        settled = true;
        window.clearTimeout(timeout);
        URL.revokeObjectURL(url);
        resolve(Math.ceil(seconds / 60));
      }
    };
    const fail = () => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timeout);
      URL.revokeObjectURL(url);
      reject(new Error(`We could not read this ${kind}'s duration. Please use a standard MP3, M4A, MP4, MOV, or WebM file and try again.`));
    };
    const timeout = window.setTimeout(fail, 20000);
    element.preload = "metadata";
    element.onloadedmetadata = () => {
      if (Number.isFinite(element.duration)) return finish(element.duration);
      // Some mobile-recorded media reports Infinity until the browser seeks.
      element.currentTime = Number.MAX_SAFE_INTEGER;
    };
    element.ondurationchange = () => finish(element.duration);
    element.ontimeupdate = () => finish(element.duration);
    element.onerror = fail;
    element.src = url;
    element.load();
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
  const [uploadProgress, setUploadProgress] = useState<Record<string, number>>({});
  const activeUploads = useRef<Partial<Record<FieldKey, { abort: () => void; path: string }>>>({});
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
  const extrasSpec = useMemo(() => extraSpecsFor(slug, extras), [slug, extras]);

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

  const pricingSource = service ? sourceFor(service) : 'fixed';
  const usesUploadedPages = ['document_upload','file_upload','spreadsheet_upload'].includes(pricingSource);
  const quantity = service ? serviceQuantity(service, {length, inputText: richTextToPlain(inputText), extras, attachments}) : 0;
  const detectedMinutes = ['audio_upload','video_upload'].includes(pricingSource) ? quantity : 0;
  const detectedPages = usesUploadedPages ? quantity : 0;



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
  const deliveryDays = service ? serviceDays(service, quantity) : 0;
  const standardDeliveryDays = service && Number(service.delivery_days) > 0 ? Number(service.delivery_days) : 3;
  const sizeError = service ? serviceSizeError(service, quantity) : null;
  const expected = service ? addBusinessDays(new Date(), deliveryDays) : null;

  const customSizeNeeded = needsCustomSize(slug, extras);
  const hasCustomSize = Number(extras.dimension_height) > 0 && Number(extras.dimension_width) > 0;
  const presetDimensionsSelected = slug === "social-graphic-design" ? Boolean(extras.graphic_format) : Boolean(SIZE_SPECS[slug] && extras.output_size);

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
      if (f === "dimensions_px" && !(presetDimensionsSelected && (!customSizeNeeded || hasCustomSize)) && !hasCustomSize) out.push("Dimensions");
      if (UPLOAD_FIELDS.has(f) && !attachments.some((a) => a.field === f)) out.push(FIELD_LABEL[f]);
    }
    for (const e of extrasSpec) if (e.required && !extras[e.key]) out.push(e.label);
    if (customSizeNeeded && !hasCustomSize) out.push("Custom dimensions");
    return out;
  }, [required, extrasSpec, title, brief, inputText, length, extras, attachments, model, usesUploadedPages, presetDimensionsSelected, customSizeNeeded, hasCustomSize]);

  const readyToPay = quantity > 0 && missing.length === 0 && !isUploading && price > 0 && !sizeError && agreeOrder;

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

  function fieldDeterminesPrice(field: FieldKey) {
    return field === pricingSource;
  }

  function maxFilesFor(field: FieldKey) {
    return slug === "social-graphic-design" && field === "image_upload" ? 5 : 1;
  }

  // Files go straight to storage. Nothing is read, converted or compressed first,
  // and the file itself never passes through the app server or the database.
  async function uploadToStorage(file: File, path: string, accessToken: string, field: FieldKey, onProgress: (value: number) => void) {
    const projectUrl = import.meta.env.VITE_SUPABASE_URL;
    const publishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || import.meta.env.VITE_SUPABASE_ANON_KEY;
    if (!projectUrl || !publishableKey) throw new Error("Upload service is unavailable");

    // Small files: one direct request is quicker than opening a resumable session.
    if (file.size <= 6 * 1024 * 1024) {
      await new Promise<void>((resolve, reject) => {
        const request = new XMLHttpRequest();
        activeUploads.current[field] = { abort: () => request.abort(), path };
        request.open("POST", `${projectUrl}/storage/v1/object/order-uploads/${path.split("/").map(encodeURIComponent).join("/")}`);
        request.setRequestHeader("authorization", `Bearer ${accessToken}`);
        request.setRequestHeader("apikey", publishableKey);
        request.setRequestHeader("content-type", file.type || "application/octet-stream");
        request.setRequestHeader("x-upsert", "false");
        request.upload.onprogress = (event) => onProgress(event.lengthComputable ? Math.floor(event.loaded / event.total * 100) : 0);
        request.onload = () => request.status >= 200 && request.status < 300
          ? resolve()
          : reject(new Error("Upload failed. Please try again."));
        request.onerror = () => reject(new Error("Upload failed. Please try again."));
        request.onabort = () => reject(new Error("UPLOAD_CANCELLED"));
        request.send(file);
      });
      return;
    }

    // Long audio and video: resumable transfer in 6 MB parts, retried on a drop.
    // Storage streams each part, so hour-long media never loads fully into memory.
    await new Promise<void>((resolve, reject) => {
      let cancelled = false;
      const transfer = new TusUpload(file, {
        endpoint: `${projectUrl}/storage/v1/upload/resumable`,
        retryDelays: [0, 1000, 3000, 5000, 10000, 20000],
        chunkSize: 6 * 1024 * 1024,
        uploadDataDuringCreation: true,
        removeFingerprintOnSuccess: true,
        storeFingerprintForResuming: true,
        headers: { authorization: `Bearer ${accessToken}`, apikey: publishableKey },
        metadata: { bucketName: "order-uploads", objectName: path, contentType: file.type || "application/octet-stream", cacheControl: "3600" },
        onProgress: (sent, total) => onProgress(total ? Math.floor(sent / total * 100) : 0),
        onError: reject,
        onSuccess: () => { if (!cancelled) resolve(); },
      });
      activeUploads.current[field] = {
        abort: () => {
          cancelled = true;
          void transfer.abort(true).finally(() => reject(new Error("UPLOAD_CANCELLED")));
        },
        path,
      };
      transfer.findPreviousUploads().then((previous) => {
        if (previous[0]) transfer.resumeFromPreviousUpload(previous[0]);
        transfer.start();
      }).catch(reject);
    });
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

    setUploadProgress(current => ({...current, [field]: 0}));
    setUploadingFields((current) => [...current, field]);
    try {
      const detect = (async () => {
        if (fieldDeterminesPrice(field) && field === "audio_upload") return { durationMinutes: await detectDurationMinutes(file, "audio") };
        if (fieldDeterminesPrice(field) && field === "video_upload") return { durationMinutes: await detectDurationMinutes(file, "video") };
        if (
          fieldDeterminesPrice(field) && usesUploadedPages &&
          (field === "document_upload" || field === "file_upload" || field === "spreadsheet_upload")
        ) {
          return { pageCount: await detectDocumentPageCount(file) };
        }
        return {};
      })();

      const { data: auth } = await supabase.auth.getSession();
      const session = auth.session;
      if (!session?.user?.id || !session.access_token) throw new Error("Not signed in");
      uidRef.current = session.user.id;
      const safe = file.name.replace(/[^\w.\-]+/g, "_");
      const path = `${session.user.id}/${service.slug}/${Date.now()}-${crypto.randomUUID()}-${safe}`;

      // Metadata reading and transfer happen together. A priced attachment is
      // committed only when both have succeeded.
      const [metadataResult, uploadResult] = await Promise.allSettled([
        detect,
        uploadToStorage(file, path, session.access_token, field, value => setUploadProgress(current => ({...current, [field]: value}))),
      ]);
      if (uploadResult.status === "rejected") throw uploadResult.reason;
      if (metadataResult.status === "rejected") {
        await supabase.storage.from("order-uploads").remove([path]);
        throw metadataResult.reason;
      }
      const meta = metadataResult.value;

      setAttachments((current) => [
        ...current,
        { field, path, name: file.name, size: file.size, mime: file.type || "", ...meta },
      ]);
    } catch (e: any) {
      if (e?.message !== "UPLOAD_CANCELLED") toast.error(e?.message ?? "Upload failed");
    } finally {
      delete activeUploads.current[field];
      setUploadProgress((current) => {
        const next = { ...current };
        delete next[field];
        return next;
      });
      setUploadingFields((current) => {
        const next = [...current];
        const at = next.indexOf(field);
        if (at >= 0) next.splice(at, 1);
        return next;
      });
      if (previousPath) supabase.storage.from("order-uploads").remove([previousPath]).catch(() => {});
    }
  }

  async function cancelUpload(field: FieldKey) {
    const active = activeUploads.current[field];
    if (!active) return;
    active.abort();
    delete activeUploads.current[field];
    setUploadingFields((current) => current.filter((value) => value !== field));
    setUploadProgress((current) => {
      const next = { ...current };
      delete next[field];
      return next;
    });
    await supabase.storage.from("order-uploads").remove([active.path]).catch(() => {});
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
    if (isUploading) return toast.error("Wait for all uploads to finish");
    if (!agreeOrder) return toast.error("Agree to the Order Policies and Terms to continue");
    if (missing.length > 0) return toast.error(`Still needed: ${missing.join(", ")}`);
    // Enforce required fields.
    for (const f of required) {
      if (f === "task_title" && !title.trim()) return toast.error("Task title is required");
      if (f === "brief_instructions" && !brief.trim()) return toast.error("Brief instructions are required");
      if (f === "input_text" && !richTextToPlain(inputText).trim()) return toast.error("Input text is required");
      if (f === "length" && !(length > 0) && model !== "per_minute" && !usesUploadedPages) return toast.error("Please enter a length / quantity");
      if (f === "dimensions_px" && !(presetDimensionsSelected && (!customSizeNeeded || hasCustomSize)) && !hasCustomSize) {
        return toast.error("Please select or enter dimensions");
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
    if (pricingSource === "pages_selected") prefixLines.push(`Pages: ${selectedPages(extras.pages_selected).join(", ")}`);
    const extrasPrefix = prefixLines.join("\n");
    const finalBrief = extrasPrefix ? `${extrasPrefix}\n\n${brief}` : brief;


    setBusy(true);
    try {
      const res = await create({ data: {
        serviceId: service.id,
        title: title.trim(),
        brief: finalBrief,
        extras,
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
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3 sm:flex sm:flex-wrap sm:justify-between">
        <div className="min-w-0">
          <p className="text-xs uppercase tracking-wide text-muted-foreground">{service.category}</p>
          <h1 className="break-words font-display text-4xl">{service.name}</h1>
          <p className="mt-2 max-w-xl text-muted-foreground">{service.description}</p>
          <p className="mt-2 inline-flex items-center gap-1 text-sm text-muted-foreground"><Clock className="h-3 w-3" /> {standardDeliveryDays} {standardDeliveryDays === 1 ? "day" : "days"} standard delivery</p>
        </div>
      </div>

      <div className="mt-8 grid gap-6 lg:grid-cols-[1fr_320px]">
        <Card className="p-6 space-y-5">
          {allFields.map((f) => (
            <div key={f} className="space-y-5">
              <FieldInput
                field={f}
                slug={service.slug}
                category={service.category}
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
                progress={uploadProgress[f] ?? 0}
                onCancelUpload={cancelUpload}
              />
              {f === "brief_instructions" && (
                <><ExtraFields specs={extrasSpec} values={extras} setValues={setExtras} slug={slug} />{pricingSource === "pages_selected" && <PageChoices value={extras.pages_selected} onChange={value => setExtras(current => ({...current, pages_selected:value}))} />}</>
              )}
            </div>
          ))}
          {!allFields.includes("brief_instructions") && (
            <><ExtraFields specs={extrasSpec} values={extras} setValues={setExtras} slug={slug} />{pricingSource === "pages_selected" && <PageChoices value={extras.pages_selected} onChange={value => setExtras(current => ({...current, pages_selected:value}))} />}</>
          )}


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
              Delivery: {deliveryDays} {deliveryDays === 1 ? "day" : "days"} delivery · Expected {formatLongDate(expected)}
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
          {!busy && !readyToPay && !isUploading && (
            <p className="text-xs text-muted-foreground">
              {missing.length > 0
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

function ExtraFields({ specs, values, setValues, slug }: {
  specs: ExtraSpec[];
  values: Record<string, string>;
  setValues: React.Dispatch<React.SetStateAction<Record<string, string>>>;
  slug: string;
}) {
  const custom = needsCustomSize(slug, values);
  const setDimension = (key: string, value: string) => setValues((current) => ({ ...current, [key]: value }));
  return (
    <>
      {specs.map((spec) => (
        <div key={spec.key}>
          <Label htmlFor={`x_${spec.key}`}>{spec.label}{spec.required ? " *" : ""}</Label>
          <select
            id={`x_${spec.key}`}
            value={values[spec.key] ?? ""}
            onChange={(event) => setValues((current) => {
              const next = { ...current, [spec.key]: event.target.value };
              for (const key of spec.resetKeys ?? []) delete next[key];
              return next;
            })}
            className="mt-1 block w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
          >
            <option value="">Select {spec.label.toLowerCase()}…</option>
            {spec.options.map((option) => <option key={option} value={option}>{option}</option>)}
          </select>
        </div>
      ))}
      {custom && (
        <div>
          <Label>Custom dimensions *</Label>
          <div className="mt-1 grid gap-3 sm:grid-cols-2">
            <div>
              <Label htmlFor={`custom_width_${slug}`} className="text-xs text-muted-foreground">Width</Label>
              <Input id={`custom_width_${slug}`} type="number" min={1} value={values.dimension_width ?? ""} onChange={(event) => setDimension("dimension_width", event.target.value)} />
            </div>
            <div>
              <Label htmlFor={`custom_height_${slug}`} className="text-xs text-muted-foreground">Height</Label>
              <Input id={`custom_height_${slug}`} type="number" min={1} value={values.dimension_height ?? ""} onChange={(event) => setDimension("dimension_height", event.target.value)} />
            </div>
          </div>
        </div>
      )}
    </>
  );
}

function Remaining(_props: { text: string; min: number }) {
  return null;
}

function FieldInput(props: {
  field: FieldKey; slug: string; category: string; required: boolean; model: PricingModel;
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
  progress: number;
  onCancelUpload: (field: FieldKey) => void;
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
            : props.model === "per_design"
              ? (props.category.includes("Art") && !["brand-identity-design", "businesscarddesign", "business-card-design"].includes(slug) ? "Number of Design Concepts" : "Number of designs")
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
  if (f === "dimensions_px" && (slug === "social-graphic-design" || SIZE_SPECS[slug])) return null;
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
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 sm:flex sm:flex-wrap">
        <Label>{label}</Label>
        {props.uploading && (
          <div className="flex shrink-0 items-center gap-1">
            <span className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2 py-0.5 text-[11px] font-medium text-primary">Uploading {props.progress}%</span>
            <Button type="button" size="icon" variant="ghost" className="h-7 w-7" onClick={() => props.onCancelUpload(f)} aria-label="Cancel upload" title="Cancel upload"><X className="h-4 w-4" /></Button>
          </div>
        )}
      </div>
      {props.uploading && <progress aria-label="Upload progress" className="mt-2 w-full accent-primary" max={100} value={props.progress} />}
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
          onChange={async (e) => {
            const files = Array.from(e.target.files ?? []).slice(0, maxFiles - mine.length);
            for (const file of files) await props.onUpload(f, file);
            e.currentTarget.value = "";
          }}
          className="mt-1 block w-full text-sm file:mr-3 file:rounded-md file:border-0 file:bg-secondary file:px-3 file:py-1.5 file:text-sm file:font-medium disabled:opacity-50"
        />
      )}
      {isPdfPagesUpload && canAddMore && (
        <p className="mt-1 text-xs text-muted-foreground">Upload a PDF or Word file.</p>
      )}

      {mine.length > 0 && (
        <ul className="mt-2 space-y-1">
          {mine.map(({ a, i }) => (
            <li key={a.path} className="grid min-w-0 grid-cols-1 gap-2 rounded border border-border bg-secondary/50 px-2 py-2 text-xs sm:grid-cols-[minmax(0,1fr)_auto] sm:items-start">
              <span className="min-w-0 overflow-wrap-anywhere">{a.name} <span className="text-muted-foreground">· {(a.size / 1024).toFixed(0)} KB{a.durationMinutes ? ` · ${a.durationMinutes} min` : ""}{a.pageCount ? ` · ${a.pageCount} page${a.pageCount === 1 ? "" : "s"}` : ""}</span></span>
              <div className="flex min-w-0 flex-wrap items-center gap-2 sm:justify-end">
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

function PageChoices({value,onChange}:{value?:string;onChange:(v:string)=>void}) {
 const chosen=selectedPages(value);
 const [options,setOptions]=useState(['Home page','About page','Services page','Pricing page','Contact page','Product page']);
 const all=[...new Set([...options,...chosen])];
 return <div className="space-y-2"><Label>Page *</Label>{all.map((name,i)=><div className="flex items-center gap-2" key={i}>
 <input type="checkbox" aria-label={`Select ${name}`} checked={chosen.includes(name)} onChange={e=>onChange(JSON.stringify(e.target.checked?[...chosen,name]:chosen.filter(n=>n!==name)))} />
 <Input aria-label="Page name" value={name} onChange={e=>{const next=e.target.value;setOptions(all.map((n,j)=>j===i?next:n));if(chosen.includes(name))onChange(JSON.stringify(chosen.map(n=>n===name?next:n)));}} />
 </div>)}<Button variant="outline" type="button" onClick={()=>setOptions([...all,`Custom page ${all.length-5}`])}>Add page</Button></div>;
}
