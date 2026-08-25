import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, CheckCircle2, Clock, Wallet, Tag, Star } from "lucide-react";
import { Logo, LogoMark } from "@/components/Logo";

import { PricingTableDialog } from "@/components/PricingTableDialog";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { listPublicReviews } from "@/lib/reviews.functions";
import { listVisibleFaqs } from "@/lib/faqs.functions";
import { LANDING_LEGAL_ORDER, getLegalDoc } from "@/lib/legal-content";


export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Submit Tasks · Get expert work done, on-demand" },
      { name: "description", content: "Submit writing, translation, design, research, audio and video tasks to vetted experts. Pay from your wallet, track delivery and request revisions." },
      { property: "og:title", content: "Submit Tasks · Expert Work on Demand" },
      { property: "og:description", content: "Order writing, translation, design, research, audio and video work. Wallet-first checkout, fixed delivery windows and one free revision." },
      { property: "og:type", content: "website" },
      { property: "og:url", content: "https://submit-joyful-tasks.lovable.app/" },
    ],
    links: [{ rel: "canonical", href: "https://submit-joyful-tasks.lovable.app/" }],
  }),
  component: Landing,
});

function Landing() {
  const reviewsFn = useServerFn(listPublicReviews);
  const faqsFn = useServerFn(listVisibleFaqs);
  const { data: reviews } = useQuery({ queryKey: ["public-reviews"], queryFn: () => reviewsFn() });
  const { data: faqs } = useQuery({ queryKey: ["public-faqs"], queryFn: () => faqsFn() });

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="border-b border-border/60">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-5">
          <Link to="/" className="flex items-center gap-2">
            <Logo />
          </Link>

          <nav className="flex items-center gap-3 text-sm">
            <PricingTableDialog
              trigger={
                <button className="inline-flex items-center gap-1.5 text-muted-foreground hover:text-foreground">
                  <Tag className="h-3.5 w-3.5" /> Pricing
                </button>
              }
            />
            <Link to="/auth" className="text-muted-foreground hover:text-foreground">Sign in</Link>
            <Link to="/auth" search={{ mode: "signup" }} className="rounded-md bg-primary px-4 py-2 font-medium text-primary-foreground hover:bg-primary/90">
              Get started
            </Link>
          </nav>
        </div>
      </header>


      <section className="mx-auto max-w-6xl px-6 py-24">
        <div className="mx-auto max-w-3xl text-center">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-secondary px-3 py-1 text-xs text-muted-foreground">
            <LogoMark className="h-3.5 w-3.5 opacity-60" color="var(--foreground)" cutoutColor="var(--secondary)" /> Get quality work from real people, right on time.
          </span>

          <h1 className="mt-6 font-display text-6xl leading-[1.05] tracking-tight md:text-7xl">
            Submit any task. <br />
            <em className="text-accent">Get expert work back.</em>
          </h1>
          <p className="mt-6 text-lg text-muted-foreground">
            Writing, translation, design, research, audio, video and more. Pay from your wallet,
            track every order, request a revision, all in one clean workspace.
          </p>

          <div className="mt-10 flex flex-wrap justify-center gap-3">
            <Link to="/auth" search={{ mode: "signup" }} className="inline-flex items-center gap-1.5 rounded-md bg-primary px-6 py-3 font-medium text-primary-foreground hover:bg-primary/90">
              Create your account <ArrowRight className="h-4 w-4" />
            </Link>
            <Link to="/auth" className="inline-flex items-center rounded-md border border-border bg-card px-6 py-3 font-medium hover:bg-secondary">
              Sign in
            </Link>
          </div>
        </div>

        <h2 className="mt-24 font-display text-4xl text-center">How Submit Tasks works</h2>
        <div className="mt-10 grid gap-6 md:grid-cols-3">
          {[
            { icon: Wallet, title: "Wallet-first checkout", body: "Top up once, then order services in one click. No forms per checkout." },
            { icon: Clock, title: "Fixed delivery windows", body: "Every service has a set delivery time, which you can see before you buy." },
            { icon: CheckCircle2, title: "Multiple Revisions Available", body: "Not quite right? Request up to three revisions on any completed order." },
          ].map(({ icon: Icon, title, body }) => (
            <div key={title} className="rounded-2xl border border-border bg-card p-6">
              <Icon className="h-6 w-6 text-accent" />
              <h3 className="mt-4 font-display text-2xl">{title}</h3>
              <p className="mt-2 text-sm text-muted-foreground">{body}</p>
            </div>
          ))}
        </div>

        {(reviews?.length ?? 0) > 0 && (
          <div className="mt-24">
            <h2 className="font-display text-4xl text-center">What customers are saying</h2>
            <div className="mt-10 grid gap-6 md:grid-cols-3">
              {reviews!.map((r: any) => {
                const rating = Number(r.rating) || 0;
                return (
                <div key={r.id} className="rounded-2xl border border-border bg-card p-6">
                  {rating > 0 && (
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex gap-0.5">
                        {Array.from({ length: 5 }).map((_, i) => (
                          <Star key={i} className={"h-4 w-4 " + (i < rating ? "fill-red-600 text-red-600" : "fill-transparent text-muted-foreground/40")} />
                        ))}
                      </div>
                      <span className="text-xs font-medium text-muted-foreground">{rating}/5</span>
                    </div>
                  )}
                  <p className="mt-3 text-sm whitespace-pre-wrap">{r.body}</p>
                  <p className="mt-4 text-xs text-muted-foreground">by {r.author_name}</p>


                </div>
                );
              })}

            </div>
          </div>
        )}

        {(faqs?.length ?? 0) > 0 && (
          <div className="mt-24">
            <h2 className="font-display text-4xl text-center">Frequently asked questions</h2>
            <div className="mx-auto mt-10 max-w-3xl space-y-3">
              {faqs!.map((f: any) => (
                <details key={f.id} className="group rounded-xl border border-border bg-card p-5">
                  <summary className="cursor-pointer list-none font-medium flex items-center justify-between gap-3">
                    <span>{f.question}</span>
                    <span className="text-muted-foreground group-open:rotate-45 transition-transform">+</span>
                  </summary>
                  <p className="mt-3 text-sm text-muted-foreground whitespace-pre-wrap">{f.answer}</p>
                </details>
              ))}
            </div>
          </div>
        )}
      </section>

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

    </div>
  );
}
