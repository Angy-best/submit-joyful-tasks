import { createFileRoute, Link, notFound, useRouter } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";
import { Logo } from "@/components/Logo";
import { getLegalDoc, LEGAL_DOCS } from "@/lib/legal-content";

export const Route = createFileRoute("/legal/$doc")({
  head: ({ params }) => {
    const doc = getLegalDoc(params.doc);
    const title = doc ? `${doc.title} · Submit Tasks` : "Policy not found · Submit Tasks";
    const description = doc?.description ?? "This Submit Tasks policy page could not be found.";
    const url = `https://submit-joyful-tasks.lovable.app/legal/${params.doc}`;
    return {
      meta: [
        { title },
        { name: "description", content: description },
        { property: "og:title", content: title },
        { property: "og:description", content: description },
        { property: "og:type", content: "article" },
        { property: "og:url", content: url },
        { name: "twitter:card", content: "summary" },
        ...(doc ? [] : [{ name: "robots", content: "noindex" }]),
      ],
      links: doc ? [{ rel: "canonical", href: url }] : [],
    };
  },
  loader: ({ params }) => {
    if (!getLegalDoc(params.doc)) throw notFound();
    return null;
  },
  notFoundComponent: PolicyNotFound,
  component: LegalPage,
});

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="border-b border-border/60">
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-3 px-6 py-5">
          <Link to="/" className="flex items-center gap-2"><Logo /></Link>
          <BackLink />
        </div>
      </header>
      {children}
      <footer className="border-t border-border/60 py-8 text-center text-sm text-muted-foreground">
        © {new Date().getFullYear()} Submit Tasks
      </footer>
    </div>
  );
}

function BackLink() {
  const router = useRouter();
  const canGoBack = router.history.canGoBack();
  if (!canGoBack) {
    return (
      <Link to="/" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="h-4 w-4" /> Back home
      </Link>
    );
  }
  return (
    <button
      type="button"
      onClick={() => router.history.back()}
      className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
    >
      <ArrowLeft className="h-4 w-4" /> Back
    </button>
  );
}

function PolicyNotFound() {
  return (
    <Shell>
      <main className="mx-auto max-w-4xl px-6 py-20">
        <h1 className="font-display text-4xl text-destructive">Policy not found</h1>
        <p className="mt-3 text-muted-foreground">Pick a policy below.</p>
        <ul className="mt-6 space-y-2">
          {LEGAL_DOCS.map((d) => (
            <li key={d.slug}>
              <Link to="/legal/$doc" params={{ doc: d.slug }} className="underline">{d.title}</Link>
            </li>
          ))}
        </ul>
      </main>
    </Shell>
  );
}

function LegalPage() {
  const { doc: slug } = Route.useParams();
  const doc = getLegalDoc(slug)!;

  return (
    <Shell>
      <main className="mx-auto max-w-3xl px-6 py-14">
        <h1 className="font-display text-4xl text-destructive md:text-5xl">{doc.title}</h1>
        <p className="mt-2 text-sm text-muted-foreground">Effective Date: {doc.effective}</p>

        <div className="mt-8 space-y-5">
          {doc.blocks.map((b, i) => {
            if (b.type === "h") {
              return (
                <h2 key={i} className="pt-4 font-display text-2xl text-destructive">{b.text}</h2>
              );
            }
            if (b.type === "ul") {
              return (
                <ul key={i} className="list-disc space-y-1.5 pl-6 text-[15px] leading-relaxed text-muted-foreground">
                  {b.items.map((it, j) => <li key={j}>{it}</li>)}
                </ul>
              );
            }
            return <p key={i} className="text-[15px] leading-relaxed text-muted-foreground">{b.text}</p>;
          })}
        </div>

        <div className="mt-12 border-t border-border pt-6">
          <p className="text-sm font-medium">Other policies</p>
          <ul className="mt-3 grid gap-2 text-sm sm:grid-cols-2">
            {LEGAL_DOCS.filter((d) => d.slug !== doc.slug).map((d) => (
              <li key={d.slug}>
                <Link to="/legal/$doc" params={{ doc: d.slug }} className="text-muted-foreground underline hover:text-foreground">
                  {d.short}
                </Link>
              </li>
            ))}
            <li>
              <Link to="/contact" className="text-muted-foreground underline hover:text-foreground">Contact Us</Link>
            </li>
          </ul>
        </div>
      </main>
    </Shell>
  );
}
