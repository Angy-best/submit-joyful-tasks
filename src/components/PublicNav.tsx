import { Link, useLocation } from "@tanstack/react-router";
import { Tag, Menu } from "lucide-react";
import { useState } from "react";
import { cn } from "@/lib/utils";
import { Logo } from "@/components/Logo";
import { PricingTableDialog } from "@/components/PricingTableDialog";

const LINKS = [
  { to: "/", label: "Home" },
  { to: "/about", label: "About" },
  { to: "/all-services", label: "Services" },
  { to: "/blog", label: "Blog" },
] as const;

export function PublicNav() {
  const [open, setOpen] = useState(false);
  const { pathname } = useLocation();

  const isActive = (to: string) =>
    to === "/" ? pathname === "/" : pathname === to || pathname.startsWith(to + "/");

  const linkClass = (to: string) =>
    cn(
      isActive(to) ? "text-primary font-medium" : "text-foreground/90 hover:text-foreground",
    );

  return (
    <header className="border-b border-border/60">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-6 py-5">
        <Link to="/" className="flex min-w-0 items-center gap-2">
          <Logo />
        </Link>

        <nav className="hidden items-center gap-4 text-sm md:flex">
          {LINKS.map((l) => (
            <Link key={l.to} to={l.to} className={linkClass(l.to)}>
              {l.label}
            </Link>
          ))}
          <PricingTableDialog
            trigger={
              <button className="inline-flex items-center gap-1.5 text-foreground/90 hover:text-foreground">
                <Tag className="h-3.5 w-3.5" /> Pricing
              </button>
            }
          />
          <Link to="/auth" className="text-foreground/90 hover:text-foreground">Sign in</Link>
          <Link to="/auth" search={{ mode: "signup" }} className="rounded-md bg-primary px-4 py-2 font-medium text-primary-foreground hover:bg-primary/90">
            Get started
          </Link>
        </nav>

        <button
          onClick={() => setOpen((v) => !v)}
          aria-label="Menu"
          className="shrink-0 rounded-md p-2 hover:bg-secondary md:hidden"
        >
          <Menu className="h-5 w-5" />
        </button>
      </div>

      {open && (
        <div className="border-t border-border/60 px-6 py-4 md:hidden">
          <div className="flex flex-col gap-3 text-sm">
            {LINKS.map((l) => (
              <Link key={l.to} to={l.to} onClick={() => setOpen(false)} className={linkClass(l.to)}>
                {l.label}
              </Link>
            ))}
            <PricingTableDialog
              trigger={
                <button className="inline-flex items-center gap-1.5 text-left text-foreground/90 hover:text-foreground">
                  <Tag className="h-3.5 w-3.5" /> Pricing
                </button>
              }
            />
            <Link to="/auth" onClick={() => setOpen(false)} className="text-foreground/90 hover:text-foreground">Sign in</Link>
            <Link to="/auth" search={{ mode: "signup" }} onClick={() => setOpen(false)} className="rounded-md bg-primary px-4 py-2 text-center font-medium text-primary-foreground hover:bg-primary/90">
              Get started
            </Link>
          </div>
        </div>
      )}
    </header>
  );
}
