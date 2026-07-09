import { useEffect, useRef, useState } from "react";
import { LogoMark } from "@/components/Logo";

/**
 * Discreet hold-to-unlock control. The progress bar is invisible until the
 * user actually presses; on completion `onComplete` fires.
 */
export function HoldToUnlock({
  label,
  onComplete,
  durationMs = 1400,
}: {
  label: string;
  onComplete: () => void;
  durationMs?: number;
}) {
  const [progress, setProgress] = useState(0);
  const [holding, setHolding] = useState(false);
  const rafRef = useRef<number | null>(null);
  const startedAt = useRef<number>(0);
  const done = useRef(false);

  function stop() {
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    rafRef.current = null;
    setHolding(false);
    if (!done.current) setProgress(0);
  }

  function start() {
    if (done.current) return;
    setHolding(true);
    startedAt.current = performance.now();
    const tick = (now: number) => {
      const p = Math.min(1, (now - startedAt.current) / durationMs);
      setProgress(p);
      if (p >= 1) {
        done.current = true;
        setHolding(false);
        onComplete();
        return;
      }
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
  }

  useEffect(() => () => { if (rafRef.current) cancelAnimationFrame(rafRef.current); }, []);

  const pct = Math.round(progress * 100);
  return (
    <button
      type="button"
      onMouseDown={start}
      onMouseUp={stop}
      onMouseLeave={stop}
      onTouchStart={(e) => { e.preventDefault(); start(); }}
      onTouchEnd={stop}
      onTouchCancel={stop}
      onContextMenu={(e) => e.preventDefault()}
      aria-label={label}
      className="relative w-full select-none rounded-lg px-3 py-3 text-left transition hover:bg-secondary/40 focus:outline-none"
    >
      <div className="flex items-center gap-3">
        <LogoMark className="h-6 w-6" />
        <span className="text-sm text-muted-foreground">{label}</span>
      </div>
      <div className="mt-2 h-1 w-full overflow-hidden rounded-full">
        <div
          className="h-full rounded-full bg-primary transition-[width] duration-75"
          style={{ width: holding || pct === 100 ? `${pct}%` : "0%" }}
        />
      </div>
    </button>
  );
}
