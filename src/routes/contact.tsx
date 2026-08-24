import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { ArrowLeft, Paperclip, X } from "lucide-react";
import { Logo } from "@/components/Logo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Card } from "@/components/ui/card";
import { submitContactMessage } from "@/lib/contact.functions";

export const Route = createFileRoute("/contact")({
  head: () => ({
    meta: [
      { title: "Contact Us · Submit Tasks" },
      { name: "description", content: "Send a message to the Submit Tasks team about an order, a technical issue, billing, feedback or a partnership." },
      { property: "og:title", content: "Contact Us · Submit Tasks" },
      { property: "og:description", content: "Reach the Submit Tasks support team. You do not need an account to write to us." },
      { property: "og:type", content: "website" },
      { property: "og:url", content: "https://submit-joyful-tasks.lovable.app/contact" },
      { name: "twitter:card", content: "summary" },
    ],
    links: [{ rel: "canonical", href: "https://submit-joyful-tasks.lovable.app/contact" }],
  }),
  component: ContactPage,
});

const CATEGORIES = [
  "General Inquiry",
  "Technical Support",
  "Billing",
  "Order Support",
  "Report a Problem",
  "Feedback",
  "Partnership",
  "Other",
];

const MAX_FILE_MB = 6;

function ContactPage() {
  const send = useServerFn(submitContactMessage);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [files, setFiles] = useState<File[]>([]);
  const [category, setCategory] = useState(CATEGORIES[0]);

  function pickFiles(list: FileList | null) {
    if (!list) return;
    if (files.length > 0) {
      toast.error("Only one file can be attached. Remove the current file first.");
      return;
    }
    const file = list[0];
    if (!file) return;
    if (file.size > MAX_FILE_MB * 1024 * 1024) {
      toast.error(`${file.name} is larger than ${MAX_FILE_MB} MB`);
      return;
    }
    setFiles([file]);
  }

  async function toBase64(file: File) {
    const buf = new Uint8Array(await file.arrayBuffer());
    let bin = "";
    for (let i = 0; i < buf.length; i += 8192) {
      bin += String.fromCharCode(...buf.subarray(i, i + 8192));
    }
    return btoa(bin);
  }

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    setBusy(true);
    try {
      const payload = {
        name: String(fd.get("name") ?? "").trim(),
        email: String(fd.get("email") ?? "").trim(),
        phone: String(fd.get("phone") ?? "").trim() || null,
        category,
        subject: String(fd.get("subject") ?? "").trim(),
        relatedOrder: String(fd.get("related") ?? "").trim() || null,
        message: String(fd.get("message") ?? "").trim(),
        files: await Promise.all(files.map(async (f) => ({ name: f.name, mime: f.type, data: await toBase64(f) }))),
      };
      await send({ data: payload });
      setSent(true);
      setFiles([]);
      toast.success("Message sent. Our team will get back to you.");
    } catch (err: any) {
      toast.error(err?.message ?? "Could not send your message");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="border-b border-border/60">
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-3 px-6 py-5">
          <Link to="/" className="flex items-center gap-2"><Logo /></Link>
          <BackLink />
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-6 py-14">
        <h1 className="font-display text-4xl text-destructive md:text-5xl">Contact Us</h1>
        <p className="mt-4 text-[15px] leading-relaxed text-muted-foreground">
          We are here to help. If you have any questions, need assistance with an order, wish to report a technical
          issue, submit feedback, or contact us regarding our services or policies, please reach out using the form below.
        </p>
        <p className="mt-3 text-[15px] leading-relaxed text-muted-foreground">
          Our support team will review your inquiry and respond as soon as reasonably possible. Response times may vary
          depending on the nature of your request and support volume. Please provide accurate and complete information
          to help us resolve your inquiry efficiently.
        </p>

        {sent ? (
          <Card className="mt-8 p-8 text-center">
            <h2 className="font-display text-2xl text-destructive">Message received</h2>
            <p className="mt-2 text-sm text-muted-foreground">
              Thank you for reaching out. Our support team will respond to the email address you provided.
            </p>
            <Button className="mt-5" variant="outline" onClick={() => setSent(false)}>Send another message</Button>
          </Card>
        ) : (
          <Card className="mt-8 p-6">
            <form className="grid gap-4" onSubmit={onSubmit}>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <Label htmlFor="name">Full name</Label>
                  <Input id="name" name="name" required maxLength={120} />
                </div>
                <div>
                  <Label htmlFor="email">Email address</Label>
                  <Input id="email" name="email" type="email" required maxLength={255} />
                </div>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <Label htmlFor="phone">Phone number (optional)</Label>
                  <Input id="phone" name="phone" inputMode="tel" maxLength={40} />
                </div>
                <div>
                  <Label htmlFor="category">Category</Label>
                  <select
                    id="category"
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="mt-1 block w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                  >
                    {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
                  </select>
                </div>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <Label htmlFor="subject">Title</Label>
                  <Input id="subject" name="subject" required minLength={3} maxLength={200} />
                </div>
                <div>
                  <Label htmlFor="related">Related order (optional)</Label>
                  <Input id="related" name="related" maxLength={60} placeholder="ORD-000123" />
                </div>
              </div>
              <div>
                <Label htmlFor="message">Message</Label>
                <Textarea id="message" name="message" required minLength={10} maxLength={5000} rows={7} />
              </div>

              <div>
                <Label>Attachments (optional)</Label>
                <label className="mt-1 flex cursor-pointer items-center gap-2 rounded-md border border-dashed border-border px-3 py-3 text-sm text-muted-foreground hover:bg-secondary">
                  <Paperclip className="h-4 w-4" />
                  Choose one file (up to {MAX_FILE_MB} MB)
                  <input type="file" className="hidden" onChange={(e) => { pickFiles(e.target.files); e.currentTarget.value = ""; }} />
                </label>
                {files.length > 0 && (
                  <ul className="mt-2 space-y-1">
                    {files.map((f, i) => (
                      <li key={`${f.name}-${i}`} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 rounded-md border border-border px-3 py-2 text-xs">
                        <span className="break-all">{f.name}</span>
                        <button type="button" onClick={() => setFiles(files.filter((_, j) => j !== i))} className="text-muted-foreground hover:text-destructive">
                          <X className="h-4 w-4" />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <Button type="submit" disabled={busy} className="w-full sm:w-auto">
                {busy ? "Sending" : "Submit"}
              </Button>
            </form>
          </Card>
        )}
      </main>

      <footer className="border-t border-border/60 py-8 text-center text-sm text-muted-foreground">
        © {new Date().getFullYear()} Submit Tasks
      </footer>
    </div>
  );
}

function BackLink() {
  const router = useRouter();
  if (!router.history.canGoBack()) {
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
