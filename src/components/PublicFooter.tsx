import { Link } from "@tanstack/react-router";
import { LANDING_LEGAL_ORDER, getLegalDoc } from "@/lib/legal-content";

export function PublicFooter() {
  return (
    <footer className="border-t border-border/60 py-10">
      <nav className="mx-auto flex max-w-4xl flex-wrap items-center justify-center gap-x-6 gap-y-3 px-6 text-sm">
        {LANDING_LEGAL_ORDER.map((slug) => {
          const d = getLegalDoc(slug)!;
          return (
            <Link key={slug} to="/legal/$doc" params={{ doc: slug }} className="text-muted-foreground underline underline-offset-2 hover:text-foreground">
              {d.title}
            </Link>
          );
        })}
        <Link to="/contact" className="text-muted-foreground underline underline-offset-2 hover:text-foreground">
          Contact Us
        </Link>
      </nav>
      <p className="mt-6 text-center text-sm text-muted-foreground">© {new Date().getFullYear()} Submit Tasks</p>
    </footer>
  );
}
