import { createFileRoute, Link } from "@tanstack/react-router";
import {
  ArrowRight,
  Clock3,
  Headphones,
  ReceiptText,
  RefreshCw,
  ShieldCheck,
  Star,
  Users,
  Zap,
} from "lucide-react";
import { LogoMark } from "@/components/Logo";

import { PublicNav } from "@/components/PublicNav";
import { PublicFooter } from "@/components/PublicFooter";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { listPublicReviews } from "@/lib/reviews.functions";
import { listVisibleFaqs } from "@/lib/faqs.functions";


export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Submit Tasks · Get expert work done, on-demand" },
      { name: "description", content: "Submit writing, translation, design, research, audio and video tasks to vetted experts. Pay from your wallet, track delivery and request revisions." },
      { property: "og:title", content: "Submit Tasks · Expert Work on Demand" },
      { property: "og:description", content: "Order writing, translation, design, research, audio and video work. Wallet-first checkout, fixed delivery windows and one free revision." },
      { property: "og:type", content: "website" },
      { property: "og:url", content: "https://submit-joyful-tasks.lovable.app/" },
      { name: "twitter:card", content: "summary_large_image" },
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
      <PublicNav />


      <main>
        <section className="mx-auto flex min-h-[600px] max-w-6xl items-center px-6 pb-8 pt-16 md:min-h-[540px] md:justify-center md:pb-10 md:pt-20">
          <div className="max-w-3xl text-left md:text-center">
            <h1 className="font-display text-6xl leading-[1.04] md:text-7xl lg:text-8xl">
              Submit <span className="block md:inline">any <span className="text-primary">task.</span></span>
              <span className="mt-2 block text-4xl font-medium md:text-6xl">Get expert work back.</span>
            </h1>
            <p className="mt-7 max-w-2xl text-lg leading-relaxed text-muted-foreground md:mx-auto">
              Writing, translation, design, research, audio, video and more.{" "}<br className="hidden md:block" />
              Pay from your wallet, track every order, request a revision,{" "}<br className="hidden md:block" />
              all in one clean workspace.
            </p>

            <div className="mt-9 grid gap-3 sm:flex md:justify-center">
              <Link to="/auth" search={{ mode: "signup" }} className="inline-flex min-h-12 items-center justify-center gap-2 rounded-md bg-primary px-7 py-3 font-medium text-primary-foreground transition-colors hover:bg-primary/90">
                Create your account <ArrowRight className="h-4 w-4" />
              </Link>
              <Link to="/auth" className="inline-flex min-h-12 items-center justify-center rounded-md border border-border bg-card px-7 py-3 font-medium transition-colors hover:bg-secondary">
                Sign in
              </Link>
            </div>
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-6 pb-16 pt-8 md:pb-10 md:pt-6">
          <div className="text-center">
            <p className="text-xs font-bold uppercase text-primary">Why choose us</p>
            <h2 className="mt-3 font-display text-4xl leading-tight md:text-5xl">
              Why choose <span className="text-primary">Submit Tasks?</span>
            </h2>
            <p className="mt-3 text-muted-foreground">Built for people who need quality, speed and reliability.</p>
          </div>

          <div className="mt-12 grid gap-12 sm:grid-cols-2 lg:grid-cols-4 lg:gap-8">
            {[
              { icon: Users, title: "Skilled Professionals", body: "Work with verified experts across multiple categories." },
              { icon: Zap, title: "Fast & Reliable", body: "Get your work done quickly, with consistent quality." },
              { icon: ShieldCheck, title: "Secure & Flexible", body: "Safe payments and easy order management." },
              { icon: Headphones, title: "Always Here", body: "Our support team is ready when you need us." },
            ].map(({ icon: Icon, title, body }) => (
              <div key={title} className="text-center">
                <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-accent">
                  <Icon className="h-7 w-7 text-primary" strokeWidth={2.25} />
                </div>
                <h3 className="mt-5 text-lg font-semibold">{title}</h3>
                <p className="mx-auto mt-2 max-w-56 text-sm leading-relaxed text-muted-foreground">{body}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-6 pb-16 pt-16 md:pb-20 md:pt-8">
          <div className="text-center">
            <p className="text-xs font-bold uppercase text-primary">How it works</p>
            <h2 className="mt-3 font-display text-4xl leading-tight md:text-5xl">How Submit Tasks works</h2>
            <p className="mt-3 text-muted-foreground">Simple steps. Big results.</p>
          </div>

          <div className="mt-10 grid gap-5 md:grid-cols-3">
            {[
              { n: "01", icon: ReceiptText, title: "Wallet-first checkout", body: "Top up once. Then order services in one click. No form, no extra steps." },
              { n: "02", icon: Clock3, title: "Fixed delivery windows", body: "Every service has a set delivery time, which you can see before you buy." },
              { n: "03", icon: RefreshCw, title: "Multiple Revisions Available", body: "Not quite right? Request up to three revisions on any completed order." },
            ].map(({ n, icon: Icon, title, body }) => (
              <div key={title} className="grid min-h-44 grid-cols-[auto_1fr] gap-x-4 rounded-lg border border-border bg-card p-6">
                <span className="flex h-9 w-9 items-center justify-center rounded-full bg-accent text-xs font-bold text-primary">{n}</span>
                <div>
                  <Icon className="h-7 w-7 text-primary" strokeWidth={2.25} />
                  <h3 className="mt-4 text-base font-semibold">{title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{body}</p>
                </div>
              </div>
            ))}
          </div>
        </section>

        {(reviews?.length ?? 0) > 0 && (
          <section id="reviews" className="mt-24">
            <h2 className="font-display text-4xl text-center">What our users are saying</h2>
            <div className="mt-10 grid gap-6 md:grid-cols-3">
              {reviews?.map((r: any) => {
                const rating = Number(r.rating) || 0;
                return (
                <div key={r.id} className="rounded-lg border border-border bg-card p-6">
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
          </section>
        )}

        {(faqs?.length ?? 0) > 0 && (
          <section id="faqs" className="mt-24">
            <h2 className="font-display text-4xl text-center">Frequently asked questions</h2>
            <div className="mx-auto mt-10 max-w-3xl space-y-3">
              {faqs?.map((f: any) => (
                <details key={f.id} className="group rounded-lg border border-border bg-card p-5">
                  <summary className="cursor-pointer list-none font-medium flex items-center justify-between gap-3">
                    <span>{f.question}</span>
                    <span className="text-muted-foreground group-open:rotate-45 transition-transform">+</span>
                  </summary>
                  <p className="mt-3 text-sm text-muted-foreground whitespace-pre-wrap">{f.answer}</p>
                </details>
              ))}
            </div>
          </section>
        )}

        <section className="mx-auto max-w-6xl px-6 pb-20 pt-24 md:pb-28 md:pt-32">
          <div className="mx-auto max-w-xl text-center">
            <LogoMark className="mx-auto h-16 w-16" />
            <p className="mt-2 text-2xl font-bold">Submit <span className="text-primary">Tasks</span></p>
            <h2 className="mt-8 font-display text-4xl leading-tight md:text-5xl">
              Ready to get<br />your <span className="text-primary">task</span> done?
            </h2>
            <p className="mx-auto mt-4 max-w-md text-lg leading-relaxed text-muted-foreground">
              Join thousands of happy users and experience a simpler, smarter way to get work done.
            </p>
            <div className="mx-auto mt-8 grid max-w-sm gap-3">
              <Link to="/auth" search={{ mode: "signup" }} className="inline-flex min-h-12 items-center justify-center gap-2 rounded-md bg-primary px-7 py-3 font-medium text-primary-foreground transition-colors hover:bg-primary/90">
                Create your account <ArrowRight className="h-4 w-4" />
              </Link>
              <Link to="/auth" className="inline-flex min-h-12 items-center justify-center rounded-md border border-border bg-card px-7 py-3 font-medium transition-colors hover:bg-secondary">
                Sign in
              </Link>
            </div>
          </div>
        </section>
      </main>

      <PublicFooter />

    </div>
  );
}
