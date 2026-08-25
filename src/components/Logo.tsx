export function LogoMark({
  className = "h-8 w-8",
  inverse = false,
  color,
  cutoutColor,
}: {
  className?: string;
  inverse?: boolean;
  color?: string;
  cutoutColor?: string;
}) {
  const fill = color ?? (inverse ? "#ffffff" : "#E53935");
  const cutout = cutoutColor ?? (inverse ? "#E53935" : "#ffffff");

  return (
    <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
      {/* Left leg */}
      <polygon points="6,42 20,42 26,30 19,30" fill={fill} />
      {/* Right leg */}
      <polygon points="42,42 28,42 22,30 29,30" fill={fill} />
      {/* Peak */}
      <polygon points="24,6 14,26 34,26" fill={fill} />
      {/* Inner cutout */}
      <polygon points="24,18 20,26 28,26" fill={cutout} />
    </svg>
  );
}

export function Logo({ compact = false, inverse = false }: { compact?: boolean; inverse?: boolean }) {
  return (
    <div className="flex items-center gap-2">
      <LogoMark className="h-8 w-8" inverse={inverse} />
      {!compact && (
        <span className={`text-lg font-bold tracking-tight ${inverse ? "text-white" : "text-foreground"}`}>
          Submit <span className={inverse ? "text-white/90" : "text-primary"}>Tasks</span>
        </span>
      )}
    </div>
  );
}
