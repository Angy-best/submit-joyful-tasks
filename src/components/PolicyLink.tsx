import { Link } from "@tanstack/react-router";
import { getLegalDoc } from "@/lib/legal-content";

/** Underlined inline link to a policy page, opened in a new tab so forms are not lost. */
export function PolicyLink({ slug, label }: { slug: string; label?: string }) {
  const doc = getLegalDoc(slug);
  return (
    <Link
      to="/legal/$doc"
      params={{ doc: slug }}
      target="_blank"
      rel="noreferrer"
      className="underline underline-offset-2 hover:text-foreground"
      onClick={(e) => e.stopPropagation()}
    >
      {label ?? doc?.short ?? slug}
    </Link>
  );
}

/** Checkbox row used for the compulsory agreement boxes. */
export function AgreeCheckbox({
  checked,
  onChange,
  id,
  children,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  id: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex items-start gap-2.5">
      <input
        id={id}
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="mt-0.5 h-4 w-4 shrink-0 accent-[hsl(var(--destructive))]"
      />
      <label htmlFor={id} className="min-w-0 text-sm leading-snug text-muted-foreground">
        {children}
      </label>
    </div>
  );
}
