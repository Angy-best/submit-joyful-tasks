import { useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Link } from "@tanstack/react-router";
import { listMyActiveAds, respondToAd, signPopupMedia } from "@/lib/popup-ads.functions";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { X, Star } from "lucide-react";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

const RECOMMEND_OPTIONS = ["Very Unlikely", "Unlikely", "Neutral", "Likely", "Very Likely"];
const SATISFACTION_OPTIONS = ["Very Dissatisfied", "Dissatisfied", "Neutral", "Satisfied", "Very Satisfied"];

export function PopupAdRenderer() {
  const list = useServerFn(listMyActiveAds);
  const respond = useServerFn(respondToAd);
  const signMedia = useServerFn(signPopupMedia);
  const qc = useQueryClient();
  const { data: ads } = useQuery({ queryKey: ["popup-ads"], queryFn: () => list(), staleTime: Infinity, refetchOnWindowFocus: false });

  // Ads show on every visit to the app. Within one browsing session we only skip
  // the ones already closed in that same session.
  const [closedIds, setClosedIds] = useState<string[]>(() => {
    if (typeof window === "undefined") return [];
    try { return JSON.parse(window.sessionStorage.getItem("popup-ads-closed") ?? "[]"); } catch { return []; }
  });
  const [step, setStep] = useState(1);
  const [rating, setRating] = useState<number | null>(null);
  const [recommend, setRecommend] = useState<string>("");
  const [recommendOther, setRecommendOther] = useState<string>("");
  const [satisfaction, setSatisfaction] = useState<string>("");
  const [feedback, setFeedback] = useState<string>("");
  const [mediaUrl, setMediaUrl] = useState<string | null>(null);

  const ad = useMemo(() => (ads ?? []).find((a: any) => !closedIds.includes(a.id)) ?? null, [ads, closedIds]);


  const [readyToShow, setReadyToShow] = useState(false);
  useEffect(() => {
    setReadyToShow(false);
    setStep(1); setRating(null); setRecommend(""); setRecommendOther(""); setSatisfaction(""); setFeedback(""); setMediaUrl(null);
    if (!ad) return;
    const delay =
      ad.trigger_when === "after_5s" ? 5000 :
      ad.trigger_when === "after_10s" ? 10000 :
      ad.trigger_when === "after_5min" ? 5 * 60 * 1000 : 0;
    const timer = setTimeout(() => setReadyToShow(true), delay);
    if ((ad as any).media_path) {
      signMedia({ data: { path: (ad as any).media_path } })
        .then((r: any) => setMediaUrl(r.url))
        .catch(() => {});
    }
    return () => clearTimeout(timer);
  }, [ad?.id]); // eslint-disable-line

  if (!ad || !readyToShow) return null;

  const position = ad.position as "center" | "top" | "bottom";
  const wrapperPos = position === "top" ? "items-start pt-6" : position === "bottom" ? "items-end pb-6" : "items-center";

  async function submit(withResponse = false) {
    if (!ad) return;
    const recommendFinal = recommend === "Other" ? (recommendOther.trim() || "Other") : recommend;
    try {
      await respond({
        data: {
          ad_id: ad.id,
          dismissed: true,
          rating: withResponse ? rating ?? undefined : undefined,
          recommend: withResponse ? recommendFinal || undefined : undefined,
          feedback: withResponse ? feedback || undefined : undefined,
          responses: withResponse ? { satisfaction: satisfaction || undefined } : undefined,
        },
      });
      if (withResponse) toast.success("Thanks for your feedback!");
    } catch (e: any) { toast.error(e?.message ?? "Failed"); return; }
    const id = ad.id as string;
    setClosedIds((prev) => {
      const next = prev.includes(id) ? prev : [...prev, id];
      try { window.sessionStorage.setItem("popup-ads-closed", JSON.stringify(next)); } catch { /* ignore */ }
      return next;
    });
    void qc;

  }

  const isReview = ad.category === "review";
  const sc = (ad as any).survey_config as {
    recommend_question?: string;
    satisfaction_question?: string;
    recommend_options?: string[];
    satisfaction_options?: string[];
  } | null | undefined;
  const recommendQ = sc?.recommend_question ?? "How likely are you to recommend Submit Tasks to others?";
  const satisfactionQ = sc?.satisfaction_question ?? "How satisfied are you with your overall experience?";
  const recommendOptions = (sc?.recommend_options ?? []).filter(Boolean).length
    ? (sc!.recommend_options as string[]).filter(Boolean)
    : RECOMMEND_OPTIONS;
  const satisfactionOptions = (sc?.satisfaction_options ?? []).filter(Boolean).length
    ? (sc!.satisfaction_options as string[]).filter(Boolean)
    : SATISFACTION_OPTIONS;

  return (
    <div role="dialog" aria-modal="true" className={cn("fixed inset-0 z-[80] flex justify-center bg-black/40 backdrop-blur-sm px-4", wrapperPos)}>
      <div className="relative w-full max-w-md rounded-xl bg-card p-5 shadow-xl border border-border">
        <button onClick={() => submit(false)} aria-label="Close" className="absolute right-3 top-3 rounded-full p-1 text-muted-foreground hover:bg-secondary hover:text-foreground">
          <X className="h-4 w-4" />
        </button>

        {mediaUrl && (ad as any).media_type === "image" && (
          <img src={mediaUrl} alt="" className="mb-3 w-full rounded-lg object-cover" style={{ aspectRatio: "1 / 1" }} />
        )}
        {mediaUrl && (ad as any).media_type === "video" && (
          <video src={mediaUrl} controls playsInline className="mb-3 w-full rounded-lg" style={{ aspectRatio: "1 / 1" }} />
        )}

        {ad.title && <h3 className="font-display text-xl pr-6">{ad.title}</h3>}
        {!isReview && <p className="mt-2 whitespace-pre-wrap text-sm">{ad.body}</p>}

        {isReview ? (
          <div className="mt-4 space-y-4">
            {step === 1 && (
              <div>
                <p className="text-sm font-medium mb-2">{ad.body || "Rate your experience"}</p>
                <div className="flex gap-1">
                  {[1, 2, 3, 4, 5].map((n) => (
                    <button key={n} type="button" onClick={() => setRating(n)} aria-label={`${n} star`}
                      className={cn("p-1", (rating ?? 0) >= n ? "text-yellow-500" : "text-muted-foreground/50")}>
                      <Star className="h-6 w-6 fill-current" />
                    </button>
                  ))}
                </div>
                <div className="mt-4 flex justify-end">
                  <Button size="sm" disabled={!rating} onClick={() => setStep(2)}>Next</Button>
                </div>
              </div>
            )}
            {step === 2 && (
              <div>
                <p className="text-sm font-medium mb-2">{recommendQ}</p>
                <div className="flex flex-wrap gap-1">
                  {[...RECOMMEND_OPTIONS, "Other"].map((r) => (
                    <button key={r} type="button" onClick={() => setRecommend(r)}
                      className={cn("rounded-full border px-3 py-1 text-xs", recommend === r ? "border-primary bg-primary text-primary-foreground" : "border-border")}>
                      {r}
                    </button>
                  ))}
                </div>
                {recommend === "Other" && (
                  <Textarea
                    className="mt-2"
                    rows={2}
                    value={recommendOther}
                    onChange={(e) => setRecommendOther(e.target.value)}
                    placeholder="Tell us your answer"
                  />
                )}
                <div className="mt-4 flex justify-between">
                  <Button size="sm" variant="outline" onClick={() => setStep(1)}>Back</Button>
                  <Button size="sm" disabled={!recommend || (recommend === "Other" && !recommendOther.trim())} onClick={() => setStep(3)}>Next</Button>
                </div>
              </div>
            )}
            {step === 3 && (
              <div>
                <p className="text-sm font-medium mb-2">{satisfactionQ}</p>
                <div className="flex flex-wrap gap-1">
                  {SATISFACTION_OPTIONS.map((r) => (
                    <button key={r} type="button" onClick={() => setSatisfaction(r)}
                      className={cn("rounded-full border px-3 py-1 text-xs", satisfaction === r ? "border-primary bg-primary text-primary-foreground" : "border-border")}>
                      {r}
                    </button>
                  ))}
                </div>
                <div className="mt-4 flex justify-between">
                  <Button size="sm" variant="outline" onClick={() => setStep(2)}>Back</Button>
                  <Button size="sm" disabled={!satisfaction} onClick={() => setStep(4)}>Next</Button>
                </div>
              </div>
            )}
            {step === 4 && (
              <div>
                <p className="text-sm font-medium mb-2">Additional feedback (optional)</p>
                <Textarea rows={4} value={feedback} onChange={(e) => setFeedback(e.target.value)} placeholder="Anything you'd like us to know?" />
                <div className="mt-4 flex justify-between">
                  <Button size="sm" variant="outline" onClick={() => setStep(3)}>Back</Button>
                  <Button size="sm" onClick={() => submit(true)}>Submit Feedback</Button>
                </div>
              </div>
            )}
          </div>
        ) : (
          ad.cta_label && ad.cta_href && (
            <div className="mt-4 flex justify-end">
              {String(ad.cta_href).startsWith("http") ? (
                <Button asChild size="sm">
                  <a href={ad.cta_href} target="_blank" rel="noreferrer" onClick={() => submit(false)}>{ad.cta_label}</a>
                </Button>
              ) : (
                <Button asChild size="sm">
                  <Link to={ad.cta_href} onClick={() => submit(false)}>{ad.cta_label}</Link>
                </Button>
              )}
            </div>
          )
        )}
      </div>
    </div>
  );
}
