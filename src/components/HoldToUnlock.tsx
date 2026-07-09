import { useEffect, useRef, useState } from "react";
import { LogoMark } from "@/components/Logo";

/**
 * Very discreet hold-to-unlock control. Just a small logo — no label,
 * no visible progress bar. Holding for `durationMs` fires `onComplete`.
 */
export function HoldToUnlock({
  onComplete,
  durationMs = 1400,
  className,
}: {
  onComplete: () => void;
  durationMs?: number;
  className?: string;
  label?: string; // accepted for API compatibility; not rendered
}) {
  const [holding, setHolding] = useState(false);
  const rafRef = useRef<number | null>(null);
  const startedAt = useRef<number>(0);
  const done = useRef(false);

  function stop() {
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    rafRef.current = null;
    setHolding(false);
  }

  function start() {
    if (done.current) return;
    setHolding(true);
    startedAt.current = performance.now();
    const tick = (now: number) => {
      const p = Math.min(1, (now - startedAt.current) / durationMs);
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
      aria-label="\u00A0"
      className={
        "inline-flex select-none items-center justify-center rounded-md p-2 opacity-40 transition hover:opacity-70 focus:outline-none " +
        (holding ? "opacity-90 " : "") +
        (className ?? "")
      }
    >
      <LogoMark className="h-5 w-5" />
    </button>
  );
}
