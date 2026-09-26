import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useRef, useState } from "react";
import { ArrowRight, Check, Star } from "lucide-react";
import { PublicNav } from "@/components/PublicNav";
import { PublicFooter } from "@/components/PublicFooter";
import { LogoMark } from "@/components/Logo";
import { listPublicReviews } from "@/lib/reviews.functions";
import { listVisibleFaqs } from "@/lib/faqs.functions";
import { listPublicServices } from "@/lib/public-services.functions";
import aboutMobile from "@/assets/about-mobile.png.asset.json";
import aboutDesktop from "@/assets/about-desktop-2026.png.asset.json";
import workspaceImage from "@/assets/about-workspace.png";

export const Route = createFileRoute("/about")({
  head: () => ({
    meta: [
      { title: "About Submit Tasks · What Submit Tasks is and how it works" },
      {
        name: "description",
        content:
          "Submit Tasks is a platform where you submit a task, see the price upfront and get it completed by a vetted professional. No booking fees, no discovery calls, no negotiating.",
      },
      { property: "og:title", content: "About Submit Tasks · Skip the hiring process" },
      {
        property: "og:description",
        content:
          "Learn what Submit Tasks is, who it is for, what you can submit and why people use it instead of searching for freelancers.",
      },
      { property: "og:type", content: "website" },
      { property: "og:url", content: "https://submit-joyful-tasks.lovable.app/about" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [{ rel: "canonical", href: "https://submit-joyful-tasks.lovable.app/about" }],
    scripts: [
      {
        type: "application/ld+json",
        children: JSON.stringify({
          "@context": "https://schema.org",
          "@type": "AboutPage",
          name: "About Submit Tasks",
          description:
            "Submit Tasks is an online platform for businesses, creators and individuals to submit writing, design, translation, research, audio and video tasks to vetted professionals at a clear price.",
          isPartOf: { "@id": "https://submit-joyful-tasks.lovable.app/#website" },
        }),
      },
    ],
  }),
  component: AboutPage,
});

const STEPS = [
  { n: "01", t: "Choose a service", b: "Browse the services and pick the one that matches the work you need done. Every service shows what it covers, what it costs and how long it takes." },
  { n: "02", t: "Tell us what you need", b: "Fill in the short task form with your instructions, files and any details the expert needs to deliver exactly what you want." },
  { n: "03", t: "Pay and submit your task", b: "Pay from your Submit Tasks wallet in one click. The price you saw is the price you pay, with no booking fee and no hidden charges." },
  { n: "04", t: "An expert gets to work", b: "We match your task with a professional who has the right skill for that service, then manage the work from start to delivery." },
  { n: "05", t: "Receive your completed work", b: "Your finished files arrive inside your account before the delivery date, ready to download and use." },
  { n: "06", t: "Review or request a revision", b: "Happy with it? Leave a review. Something needs changing? Request a revision through a clear process, up to three times within seven days of delivery." },
];

const AUDIENCE = [
  { t: "For businesses", b: "Get marketing, design, writing and other professional tasks handled without adding to your payroll." },
  { t: "For entrepreneurs", b: "Get the work you do not have the time or the expertise to do yourself, finished properly." },
  { t: "For creators", b: "Get help with content, design, editing, captions, scripts and everything around your publishing schedule." },
  { t: "For individuals", b: "Outsource the tasks you need completed professionally, from documents and translations to personal projects." },
  { t: "For startups", b: "Move quickly on the work that supports your launch without hiring for every single skill you need." },
  { t: "For freelancers", b: "Pass on the parts of a client project that sit outside your skill set and still deliver complete work." },
  { t: "For agencies", b: "Extend your team on demand when volume rises, without the cost of another permanent hire." },
  { t: "For brands and companies", b: "Keep campaigns, content and creative work moving with one reliable place to send every task." },
  { t: "For founders and executives", b: "Hand over the work that eats your day, from research and reports to presentations and writing." },
];

const ROLES = [
  { t: "We act as your HR", s: "Vetting and choosing the best expert", b: "We handle the search, the vetting and the selection, matching your task with the right professional for the work." },
  { t: "We act as your project manager", s: "Defining and managing the assignment", b: "We structure your task around the right service, requirements and deliverables, then oversee it from submission to delivery so you do not have to manage the person doing the work." },
  { t: "We act as your quality control", s: "Ensuring the work meets the standard", b: "We make sure your task is completed according to the requirements and the quality standard expected for that service." },
  { t: "We act as your support team", s: "Handling issues when things do not go as planned", b: "If an expert does not meet the requirements or something needs attention, Submit Tasks manages the issue, the feedback and the revision process for you." },
  { t: "We act as your workforce", s: "Keeping your workforce flexible", b: "Access skilled professionals whenever you need them, without the cost, commitment or process of permanently hiring, onboarding and maintaining another employee." },
  { t: "We act as your work hub", s: "Keeping everything in one place", b: "Manage your tasks, files, payments, updates, completed work and task history from a single platform." },
];

const DIFFERENCES = [
  { t: "No freelancer hunting", b: "Tell us what you need instead of searching through endless profiles and comparing strangers." },
  { t: "Clear pricing", b: "Know what your task costs before you submit it. No quotes, no negotiation, no surprises." },
  { t: "One place for your work", b: "Keep your tasks, payments, files and completed work together in one account." },
  { t: "Quality focused", b: "Every task is handled according to defined service requirements, not guesswork." },
  { t: "Simple revisions", b: "If something needs changing, you have a clear revision process instead of an awkward conversation." },
];

const IMPACT = [
  { value: "500+", label: "Verified Experts" },
  { value: "10K+", label: "Tasks Completed" },
  { value: "4.9/5", label: "Average\nRating" },
] as const;

function AboutArtwork() {
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);
  const imageRef = useRef<HTMLImageElement>(null);

  useEffect(() => {
    const image = imageRef.current;
    if (!image?.complete) return;
    if (image.naturalWidth > 0) setLoaded(true);
    else setFailed(true);
  }, []);

  if (failed) return null;

  return (
    <picture className="mt-12 block">
      <source media="(min-width: 768px)" srcSet={aboutDesktop.url} />
      <img
        ref={imageRef}
        src={aboutMobile.url}
        alt=""
        aria-hidden="true"
        onLoad={() => setLoaded(true)}
        onError={() => setFailed(true)}
        className={loaded ? "block w-full rounded-3xl border border-border" : "invisible block w-full"}
        loading="eager"
      />
    </picture>
  );
}

function AboutPage() {
  const reviewsFn = useServerFn(listPublicReviews);
  const faqsFn = useServerFn(listVisibleFaqs);
  const servicesFn = useServerFn(listPublicServices);
  const { data: reviews } = useQuery({ queryKey: ["public-reviews"], queryFn: () => reviewsFn() });
  const { data: faqs } = useQuery({ queryKey: ["public-faqs"], queryFn: () => faqsFn() });
  const { data: services } = useQuery({ queryKey: ["public-services"], queryFn: () => servicesFn() });

  const categories = Array.from(
    (services ?? []).reduce((map, s: any) => {
      const arr = map.get(s.category) ?? [];
      arr.push(s);
      map.set(s.category, arr);
      return map;
    }, new Map<string, any[]>()),
  ).sort((a, b) => String(a[0]).localeCompare(String(b[0]), undefined, { sensitivity: "base" }));

  return (
    <div className="min-h-screen bg-background text-foreground">
      <PublicNav />

      <main className="mx-auto max-w-6xl px-6 py-20">
        {/* 1. Hero */}
        <section className="mx-auto max-w-3xl">
          <h1 className="font-display text-5xl leading-[1.05] tracking-tight md:text-6xl">
            About Submit <span className="inline-block border-b-4 border-primary pb-1 text-primary">Tasks</span>
          </h1>
          <p className="mt-6 text-lg text-muted-foreground">
            Submit Tasks is a professional services platform that makes it easy to get work done. Writing, translation,
            design, research, audio, video and more are available as ready to order services, each with a fixed price
            and delivery window you can see before you pay. Choose the service you need, describe your task, pay from
            your wallet and receive completed work from a professional. Submit Tasks serves businesses, individuals,
            brands and creators across the USA, the UK and the rest of the world.
          </p>
          <p className="mt-4 text-lg text-muted-foreground">
            There are no booking requests, booking fees, inquiries, quotes, discovery calls or days spent negotiating a
            price. You see the service, see the price, submit your task and the work begins. Submit Tasks then assigns
            your task to a professional with the right skills, who works on it based on your instructions and the
            requirements of the service. We manage the assignment and keep the process organised, while the professional
            focuses on completing your work and delivering it to you before the stipulated deadline.
          </p>
        </section>

        {/* Hero artwork: portrait on mobile, landscape on desktop */}
        <AboutArtwork />

        {/* Mission and vision */}
        <section className="mt-20 grid gap-6 md:grid-cols-2">
          <div className="rounded-3xl border border-border bg-card p-8">
            <h2 className="font-display text-3xl">Our Mission</h2>
            <p className="mt-3 text-lg font-medium">To make professional work simple to get.</p>
            <p className="mt-4 text-muted-foreground">
              We believe getting something done should not require you to become a recruiter first. You should be able
              to find the service you need, know the price upfront, submit your task and trust that it is being handled
              by a vetted professional.
            </p>
          </div>
          <div className="rounded-3xl border border-border bg-card p-8">
            <h2 className="font-display text-3xl">Our Vision</h2>
            <p className="mt-3 text-lg font-medium">To become the place people go when something needs to get done.</p>
            <p className="mt-4 text-muted-foreground">
              We are building a single platform where professional tasks of all kinds can be submitted, managed and
              delivered with confidence, making quality work easier to access wherever you are in the world.
            </p>
          </div>
        </section>

        {/* Platform impact */}
        <section aria-label="Submit Tasks in numbers" className="mt-16 border-y border-border py-10 md:mt-20 md:py-12">
          <div className="grid grid-cols-3 divide-x divide-border">
            {IMPACT.map((item) => (
              <div key={item.label} className="px-3 text-center sm:px-6">
                <p className="font-display text-2xl font-semibold text-primary sm:text-4xl">{item.value}</p>
                <p className="mx-auto mt-2 max-w-28 whitespace-pre-line text-xs leading-relaxed text-muted-foreground sm:text-sm">{item.label}</p>
              </div>
            ))}
          </div>
        </section>


        {/* 4. How it works */}
        <section className="mt-24">
          <h2 className="font-display text-4xl">How it works</h2>
          <div className="mt-10 grid gap-6 md:grid-cols-3">
            {STEPS.map((s) => (
              <div key={s.n} className="rounded-2xl border border-border bg-card p-6">
                <span className="font-display text-3xl text-primary">{s.n}</span>
                <h3 className="mt-3 font-display text-2xl">{s.t}</h3>
                <p className="mt-2 text-sm text-muted-foreground">{s.b}</p>
              </div>
            ))}
          </div>
        </section>

        {/* 5. Who is it for */}
        <section className="mt-24">
          <h2 className="font-display text-4xl">Who is Submit Tasks for?</h2>
          <div className="mt-10 grid gap-6 md:grid-cols-3">
            {AUDIENCE.map((a) => (
              <div key={a.t} className="rounded-2xl border border-border bg-card p-6">
                <h3 className="font-display text-xl">{a.t}</h3>
                <p className="mt-2 text-sm text-muted-foreground">{a.b}</p>
              </div>
            ))}
          </div>
        </section>

        {/* 6. What can you submit */}
        <section className="mt-24">
          <h2 className="font-display text-4xl">What can you submit?</h2>
          <p className="mt-4 max-w-3xl text-muted-foreground">
            These are the categories currently available on Submit Tasks, with the services inside each one.
          </p>
          <div className="mt-10 grid gap-6 md:grid-cols-2">
            {categories.map(([category, list]) => (
              <div key={category} className="rounded-2xl border border-border bg-card p-6">
                <h3 className="font-display text-2xl">{category}</h3>
                <ul className="mt-3 flex flex-wrap gap-2">
                  {list.map((s: any) => (
                    <li key={s.id} className="rounded-full border border-border bg-secondary px-3 py-1 text-xs text-muted-foreground">
                      {s.name}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
          <Link to="/all-services" className="mt-8 inline-flex items-center gap-1.5 font-medium text-primary hover:underline">
            Explore all services <ArrowRight className="h-4 w-4" />
          </Link>
        </section>

        {/* 7a. Why Submit Tasks, the six roles */}
        <section className="mt-24">
          <h2 className="font-display text-4xl">Why Submit Tasks?</h2>
          <div className="mt-10 grid items-stretch gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {ROLES.map((r) => (
              <div key={r.t} className="flex h-full flex-col rounded-2xl border border-border bg-card p-7">
                <h3 className="font-display text-xl leading-snug text-primary">{r.t}</h3>
                 <p className="mt-2 text-lg font-semibold leading-snug text-foreground">{r.s}</p>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{r.b}</p>
              </div>
            ))}
          </div>
        </section>

        {/* 7b. Differences */}
        <section className="mt-20">
          <h2 className="font-display text-3xl">What makes us different</h2>
          <div className="mt-8 grid items-stretch gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {DIFFERENCES.map((d) => (
              <div key={d.t} className="flex h-full flex-col rounded-2xl border border-border bg-card p-6">
                <h3 className="font-medium">{d.t}</h3>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{d.b}</p>
              </div>
            ))}
          </div>
        </section>


        {/* Skip the hiring process */}
        <section className="mt-24" aria-labelledby="skip-hiring-title">
          <div className="grid items-center gap-8 lg:grid-cols-[0.88fr_1.12fr] lg:gap-6">
            <div>
              <p className="flex items-center gap-4 text-sm font-medium uppercase text-primary"><span className="h-0.5 w-10 bg-primary" />How it works</p>
              <h2 id="skip-hiring-title" className="mt-6 font-display text-4xl leading-tight sm:text-5xl">
                Skip the hiring process.<br /><span className="text-primary">Get straight to the work.</span>
              </h2>
              <p className="mt-5 max-w-xl text-lg leading-relaxed text-muted-foreground">
                With Submit Tasks you do not have to request a booking, pay a booking fee, schedule a discovery call
                or spend days negotiating a price before getting started. There are no endless interviews, no lengthy
                onboarding and no long conversations just to find someone for a task.
              </p>
            </div>
            <div className="relative mx-auto w-full max-w-[640px] pb-5 pt-4 sm:pb-10 sm:pt-10">
              <div aria-hidden="true" className="absolute inset-x-1 bottom-7 top-7 rounded-[50%] bg-accent sm:inset-x-5" />
              <img src={workspaceImage} alt="Laptop and notebook ready for your work" loading="lazy" width={1200} height={900} className="relative ml-auto w-[88%] object-contain" />
              <ul className="relative mx-auto -mt-3 grid max-w-sm gap-2 rounded-lg border border-border bg-card p-5 shadow-sm sm:absolute sm:bottom-12 sm:left-0 sm:mt-0 sm:w-56 sm:-rotate-6">
                {["No booking fees", "No interviews", "No long wait", "Just results"].map((benefit) => (
                  <li key={benefit} className="flex items-center gap-3 text-sm font-medium"><span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground"><Check className="size-4" /></span>{benefit}</li>
                ))}
              </ul>
            </div>
          </div>
          <div className="mt-6 flex flex-col gap-5 rounded-lg bg-accent p-6 sm:flex-row sm:items-center sm:p-8">
            <div className="flex size-16 shrink-0 items-center justify-center rounded-lg bg-background"><LogoMark className="size-9" /></div>
            <div className="sm:border-l sm:border-border sm:pl-8">
              <h3 className="font-display text-xl leading-snug sm:text-2xl">See the service. See the price.<br />Submit your task.</h3>
              <p className="mt-2 max-w-3xl leading-relaxed text-muted-foreground">That is it. We handle finding and assigning the right expert for your work, so you can move from an unfinished task to completed work without the usual hiring hassle. It is professional help, without the wait.</p>
            </div>
          </div>
        </section>

        {/* 8. Approach to quality */}
        <section className="mt-24">
          <h2 className="font-display text-4xl">Our approach to quality</h2>
          <div className="mt-8 grid gap-6 md:grid-cols-2">
            {[
              { t: "How experts are selected", b: "Professionals are assigned by skill and track record on the specific service your task belongs to, not by who is available first." },
              { t: "Service standards", b: "Every service on the platform carries its own definition of what is delivered, what it includes and how long it takes." },
              { t: "Task requirements", b: "Your instructions and files travel with the task, so the expert works from your brief and not from an assumption." },
              { t: "Quality checks", b: "Completed work is checked against the requirements of the service before it is delivered to your account." },
              { t: "Revision process", b: "You can request up to three revisions within seven days of delivery, with the first one free on every task." },
              { t: "Customer feedback", b: "You can review any completed task, and that feedback goes straight to us and shapes future assignments." },
              { t: "How we handle issues", b: "If something goes wrong, our support team steps in, manages the expert and sees the task through to a proper outcome." },
              { t: "Your money is protected", b: "Payments sit in your wallet, and cancelled or rejected tasks are refunded back to your balance." },
            ].map((q) => (
              <div key={q.t} className="rounded-2xl border border-border bg-card p-6">
                <h3 className="font-display text-xl">{q.t}</h3>
                <p className="mt-2 text-sm text-muted-foreground">{q.b}</p>
              </div>
            ))}
          </div>
        </section>


        {/* Why we built Submit Tasks */}
        <section className="mt-24 rounded-lg border border-border bg-card p-6 sm:p-8 md:p-12">
          <h2 className="flex items-start gap-4 font-display text-3xl leading-tight sm:items-center sm:text-4xl"><span aria-hidden="true" className="mt-1 h-10 w-1.5 shrink-0 rounded-full bg-primary sm:mt-0" />Why we built Submit Tasks</h2>
          <div className="mt-7 h-px w-full bg-primary/60" />
          <p className="mt-7 text-lg font-semibold leading-relaxed sm:text-xl">
            Finding the right person for a task should not require endless searching, comparing profiles, negotiating
            prices and managing freelancers.
          </p>
          <p className="mt-5 text-base leading-relaxed text-muted-foreground sm:text-lg">
            That is the problem we kept seeing. A simple piece of work would turn into hours of scrolling through
            profiles, sending messages, waiting for replies, explaining the same brief again and again, and hoping the
            person you finally picked would deliver. For many people the task itself was small. The process around it
            was the expensive part.
          </p>
          <p className="mt-5 text-base leading-relaxed text-muted-foreground sm:text-lg">
            Submit Tasks was built to remove that process. Instead of hiring someone, you submit a task. We take care of
            finding, assigning and managing the professional, so you can go from "I need this done" to "It is being
            worked on" in a couple of days.
          </p>
        </section>

        {/* 10. Final CTA */}
        <section className="mt-24 text-center">
          <h2 className="font-display text-4xl">Have something that needs to get done?</h2>
          <p className="mt-4 text-lg text-muted-foreground">Tell us what you need. We will handle the rest.</p>
          <Link
            to="/auth"
            search={{ mode: "signup" }}
            className="mt-8 inline-flex items-center gap-1.5 rounded-md bg-primary px-6 py-3 font-medium text-primary-foreground hover:bg-primary/90"
          >
            Submit a task <ArrowRight className="h-4 w-4" />
          </Link>
        </section>

        {/* 11. Reviews */}
        {(reviews?.length ?? 0) > 0 && (
          <section className="mt-24">
            <h2 className="font-display text-4xl text-center">What our users are saying</h2>
            <div className="mt-10 flex snap-x gap-6 overflow-x-auto pb-4">
              {reviews!.map((r: any) => {
                const rating = Number(r.rating) || 0;
                return (
                  <div key={r.id} className="w-[300px] shrink-0 snap-start rounded-2xl border border-border bg-card p-6">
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

        {/* 12. FAQs */}
        {(faqs?.length ?? 0) > 0 && (
          <section className="mt-24">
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
          </section>
        )}
      </main>

      <PublicFooter />
    </div>
  );
}
