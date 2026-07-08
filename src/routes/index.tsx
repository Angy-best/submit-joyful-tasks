import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, CheckCircle2, Clock, Wallet, Sparkles, Tag } from "lucide-react";
import { Logo } from "@/components/Logo";
import { PricingTableDialog } from "@/components/PricingTableDialog";



export const Route = createFileRoute("/")({
  component: Landing,
});

function Landing() {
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
            <Sparkles className="h-3 w-3" /> Human-crafted work, delivered on time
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

        <div className="mt-24 grid gap-6 md:grid-cols-3">
          {[
            { icon: Wallet, title: "Wallet-first checkout", body: "Top up once, then order services in one click. No forms per checkout." },
            { icon: Clock, title: "Fixed delivery windows", body: "Every service has a set delivery time you see before you buy." },
            { icon: CheckCircle2, title: "One free revision", body: "Not quite right? Request a revision on any completed order." },
          ].map(({ icon: Icon, title, body }) => (
            <div key={title} className="rounded-2xl border border-border bg-card p-6">
              <Icon className="h-6 w-6 text-accent" />
              <h3 className="mt-4 font-display text-2xl">{title}</h3>
              <p className="mt-2 text-sm text-muted-foreground">{body}</p>
            </div>
          ))}
        </div>
      </section>

      <footer className="border-t border-border/60 py-8 text-center text-sm text-muted-foreground">
        © {new Date().getFullYear()} Submit Tasks
      </footer>
    </div>
  );
}
