import { Link } from "@tanstack/react-router";
import { LogoMark } from "@/components/Logo";
import { LANDING_LEGAL_ORDER, getLegalDoc } from "@/lib/legal-content";

const COMPANY_LINKS = [
  { to: "/about", label: "About" },
  { to: "/contact", label: "Contact Us" },
  { to: "/blog", label: "Blog" },
  { to: "/", hash: "reviews", label: "Reviews" },
  { to: "/", hash: "faqs", label: "FAQs" },
] as const;

const SERVICE_LINKS = [
  { to: "/all-services", label: "All Services" },
  { to: "/", hash: "pricing", label: "Pricing" },
] as const;

export function PublicFooter() {
  return (
    <footer className="border-t border-border/60 bg-background">
      <div className="mx-auto grid max-w-6xl gap-10 px-6 py-14 text-center md:grid-cols-[1.2fr_1fr_1fr_1fr] md:py-14 md:text-left">
        <div className="flex flex-col items-center md:items-start">
          <div className="flex items-center gap-2.5">
            <LogoMark className="h-9 w-9" />
            <span className="text-2xl font-bold tracking-tight text-foreground">Submit Tasks</span>
          </div>
          <p className="mt-3 text-sm text-muted-foreground">Real people. Real work. Real results.</p>
        </div>

        <nav aria-label="Company" className="flex flex-col items-center md:items-start">
          <h3 className="font-display text-lg font-semibold text-primary">Company</h3>
          <ul className="mt-4 space-y-3 text-sm">
            {COMPANY_LINKS.map((l) => (
              <li key={l.label}>
                <Link to={l.to} hash={"hash" in l ? l.hash : undefined} className="text-foreground/80 hover:text-foreground">
                  {l.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        <nav aria-label="Services" className="flex flex-col items-center md:items-start">
          <h3 className="font-display text-lg font-semibold text-primary">Services</h3>
          <ul className="mt-4 space-y-3 text-sm">
            {SERVICE_LINKS.map((l) => (
              <li key={l.label}>
                <Link to={l.to} hash={"hash" in l ? l.hash : undefined} className="text-foreground/80 hover:text-foreground">
                  {l.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        <nav aria-label="Legal" className="flex flex-col items-center md:items-start">
          <h3 className="font-display text-lg font-semibold text-primary">Legal</h3>
          <ul className="mt-4 space-y-3 text-sm">
            {LANDING_LEGAL_ORDER.map((slug) => {
              const d = getLegalDoc(slug)!;
              return (
                <li key={slug}>
                  <Link to="/legal/$doc" params={{ doc: slug }} className="text-foreground/80 hover:text-foreground">
                    {d.title}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
      </div>

      <div className="border-t border-border/60">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-3 px-6 py-5 text-sm text-muted-foreground sm:flex-row sm:flex-wrap">
          <span>© {new Date().getFullYear()} Submit Tasks</span>
          <span className="flex items-center gap-1.5">
            <LogoMark className="h-4 w-4" />
            <span className="font-medium text-foreground">Submit Tasks</span>
          </span>
        </div>
      </div>

      <div className="h-3 w-full bg-primary" aria-hidden="true" />
    </footer>
  );
}
