import { useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Link } from "@tanstack/react-router";
import { listMyActiveAds, respondToAd } from "@/lib/popup-ads.functions";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { X, Star } from "lucide-react";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

const RECOMMEND_OPTIONS = [
  "Very likely",
  "Likely",
  "Neutral",
  "Unlikely",
  "Very unlikely",
];

export function PopupAdRenderer() {
  const list = useServerFn(listMyActiveAds);
  const respond = useServerFn(respondToAd);
  const qc = useQueryClient();
  const { data: ads } = useQuery({ queryKey: ["popup-ads"], queryFn: () => list() });

  // Show one at a time, in order.
  const [openIndex, setOpenIndex] = useState(0);
  const [rating, setRating] = useState<number | null>(null);
  const [recommend, setRecommend] = useState<string>("");
  const [feedback, setFeedback] = useState<string>("");

  const ad = useMemo(() => (ads && ads.length > openIndex ? ads[openIndex] : null), [ads, openIndex]);

  // Trigger delay
  const [readyToShow, setReadyToShow] = useState(false);
  useEffect(() => {
    setReadyToShow(false);
    setRating(null);
    setRecommend("");
    setFeedback("");
    if (!ad) return;
    const t = ad.trigger_when === "after_5s" ? 5000 : 0;
    const timer = setTimeout(() => setReadyToShow(true), t);
    return () => clearTimeout(timer);
  }, [ad?.id]); // eslint-disable-line

  if (!ad || !readyToShow) return null;

  const position = ad.position as "center" | "top" | "bottom";
  const wrapperPos =
    position === "top"
      ? "items-start pt-6"
      : position === "bottom"
      ? "items-end pb-6"
      : "items-center";

  async function dismiss(withResponse = false) {
    if (!ad) return;
    try {
      await respond({
        data: {
          ad_id: ad.id,
          dismissed: true,
          rating: withResponse ? rating ?? undefined : undefined,
          recommend: withResponse ? recommend || undefined : undefined,
          feedback: withResponse ? feedback || undefined : undefined,
        },
      });
    } catch (e: any) {
      toast.error(e?.message ?? "Failed");
      return;
    }
    setOpenIndex((i) => i + 1);
    qc.invalidateQueries({ queryKey: ["popup-ads"] });
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      className={cn(
        "fixed inset-0 z-[80] flex justify-center bg-black/40 backdrop-blur-sm px-4",
        wrapperPos,
      )}
    >
      <div className="relative w-full max-w-md rounded-xl bg-card p-5 shadow-xl border border-border">
        <button
          onClick={() => dismiss(false)}
          aria-label="Close"
          className="absolute right-3 top-3 rounded-full p-1 text-muted-foreground hover:bg-secondary hover:text-foreground"
        >
          <X className="h-4 w-4" />
        </button>

        {ad.title && <h3 className="font-display text-xl pr-6">{ad.title}</h3>}
        <p className="mt-2 whitespace-pre-wrap text-sm">{ad.body}</p>

        {ad.rating_prompt && ad.category === "review" && (
          <div className="mt-4 space-y-3">
            <div>
              <p className="text-xs font-medium mb-1">Rate your experience</p>
              <div className="flex gap-1">
                {[1, 2, 3, 4, 5].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setRating(n)}
                    aria-label={`${n} star`}
                    className={cn("p-1", (rating ?? 0) >= n ? "text-yellow-500" : "text-muted-foreground/50")}
                  >
                    <Star className="h-5 w-5 fill-current" />
                  </button>
                ))}
              </div>
            </div>
            <div>
              <p className="text-xs font-medium mb-1">How likely are you to recommend to a friend?</p>
              <div className="flex flex-wrap gap-1">
                {RECOMMEND_OPTIONS.map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setRecommend(r)}
                    className={cn(
                      "rounded-full border px-2 py-1 text-xs",
                      recommend === r ? "border-primary bg-primary text-primary-foreground" : "border-border",
                    )}
                  >
                    {r}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <p className="text-xs font-medium mb-1">Any thoughts or recommendations? (optional)</p>
              <Textarea
                rows={3}
                value={feedback}
                onChange={(e) => setFeedback(e.target.value)}
                placeholder="Tell us more"
              />
            </div>
            <Button size="sm" className="w-full" onClick={() => dismiss(true)}>Submit</Button>
          </div>
        )}

        {ad.cta_label && ad.cta_href && !ad.rating_prompt && (
          <div className="mt-4 flex justify-end">
            {String(ad.cta_href).startsWith("http") ? (
              <Button asChild size="sm">
                <a href={ad.cta_href} target="_blank" rel="noreferrer" onClick={() => dismiss(false)}>
                  {ad.cta_label}
                </a>
              </Button>
            ) : (
              <Button asChild size="sm">
                <Link to={ad.cta_href} onClick={() => dismiss(false)}>{ad.cta_label}</Link>
              </Button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
