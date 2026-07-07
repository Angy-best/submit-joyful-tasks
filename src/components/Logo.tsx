export function LogoMark({ className = "h-8 w-8" }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
      {/* Left leg */}
      <polygon points="6,42 20,42 26,30 19,30" fill="#E53935" />
      {/* Right leg */}
      <polygon points="42,42 28,42 22,30 29,30" fill="#E53935" />
      {/* Peak */}
      <polygon points="24,6 14,26 34,26" fill="#E53935" />
      {/* Inner cutout */}
      <polygon points="24,18 20,26 28,26" fill="#ffffff" />
    </svg>
  );
}

export function Logo({ compact = false }: { compact?: boolean }) {
  return (
    <div className="flex items-center gap-2">
      <LogoMark className="h-8 w-8" />
      {!compact && (
        <span className="text-lg font-bold tracking-tight text-foreground">
          Submit <span className="text-primary">Tasks</span>
        </span>
      )}
    </div>
  );
}
