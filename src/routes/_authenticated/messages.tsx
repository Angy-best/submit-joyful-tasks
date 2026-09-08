import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { AppShell } from "@/components/AppShell";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useServerFn } from "@tanstack/react-start";
import { listInbox, markInboxRead, signInboxAttachment } from "@/lib/messages.functions";
import { useEffect, useState } from "react";
import { Download, File as FileIcon, ChevronDown, ChevronRight, Search, ListFilter } from "lucide-react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";

import { toast } from "sonner";
import { generateReceiptPdf, generateWalletReceiptPdf } from "@/lib/receipt";
import { preparePdfDownload, saveDownloadUrl } from "@/lib/pdf-download";
import { WELCOME_CATEGORY, WELCOME_STEPS } from "@/lib/welcome-steps";

/** Payment gateway IDs are internal, so keep them out of anything a user sees. */
function cleanBody(body: unknown) {
  return String(body ?? "")
    .split("\n")
    .filter((line) => !/^\s*FWID\b/i.test(line))
    .join("\n");
}

function WelcomeWalkthrough() {

  const [step, setStep] = useState(0);
  const [done, setDone] = useState(false);
  const current = WELCOME_STEPS[step]!;
  const isLast = step === WELCOME_STEPS.length - 1;

  if (done) {
    return (
      <div className="text-sm">
        <p className="font-semibold">You are all set.</p>
        <p className="mt-1 text-muted-foreground">Head to Order now whenever you are ready to submit your first task.</p>
        <Button size="sm" variant="outline" className="mt-3" onClick={() => { setStep(0); setDone(false); }}>
          Replay walkthrough
        </Button>
      </div>
    );
  }

  return (
    <div className="text-sm">
      <p className="text-xs text-muted-foreground">Step {step + 1} of {WELCOME_STEPS.length}</p>
      <p className="mt-1 font-semibold">{current.title}</p>
      <p className="mt-1 text-muted-foreground whitespace-pre-wrap break-words">{current.body}</p>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <Button size="sm" onClick={() => (isLast ? setDone(true) : setStep(step + 1))}>
          {isLast ? "Finish" : "Continue"}
        </Button>
        {step > 0 && (
          <Button size="sm" variant="outline" onClick={() => setStep(step - 1)}>Back</Button>
        )}
        <Button size="sm" variant="ghost" onClick={() => setDone(true)}>Skip</Button>
      </div>
    </div>
  );
}


export const Route = createFileRoute("/_authenticated/messages")({
  head: () => ({ meta: [{ title: "Messages · Submit Tasks" }] }),
  component: MessagesPage,
});

function MessagesPage() {
  const qc = useQueryClient();
  const fetchInbox = useServerFn(listInbox);
  const markRead = useServerFn(markInboxRead);
  const sign = useServerFn(signInboxAttachment);
  const [openId, setOpenId] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<"all" | "submitted" | "revision" | "receipt" | "delayed" | "others">("all");


  const { data: inbox } = useQuery({
    queryKey: ["inbox"],
    queryFn: () => fetchInbox(),
  });

  // Messages stay visibly unread (red shade) until the user taps them open.
  function openMessage(m: any, isOpen: boolean) {
    setOpenId(isOpen ? null : m.id);
    if (!isOpen && !m.read_at) {
      markRead({ data: { ids: [m.id] } }).then(() => {
        qc.invalidateQueries({ queryKey: ["inbox"] });
        qc.invalidateQueries({ queryKey: ["inbox-unread"] });
      });
    }
  }


  async function download(path: string, name?: string) {
    const downloadTarget = preparePdfDownload();
    try {
      const { url } = await sign({ data: { path } });
      await saveDownloadUrl(url, name, downloadTarget);
    } catch (e: any) {
      downloadTarget?.close();
      toast.error(e?.message ?? "Failed");
    }
  }

  function downloadWalletReceipt(m: any) {
    try {
      const body = String(m.body ?? "");
      const pick = (key: string) => body.match(new RegExp(`^${key}:\\s*(.+)$`, "m"))?.[1]?.trim() ?? "N/A";
      generateWalletReceiptPdf({
        fundingId: pick("Funding ID"),
        amount: pick("Amount funded"),
        method: pick("Payment method"),
        walletId: pick("Wallet ID"),
        accountName: pick("Account name"),
        email: pick("Email"),
        newBalance: pick("New wallet balance"),
        reference: pick("Transaction reference"),
        dateIso: m.created_at,

      });
    } catch (e: any) { toast.error(e?.message ?? "Failed"); }
  }

  async function downloadReceipt(orderId: string) {
    const downloadTarget = preparePdfDownload();
    try {
      const { data: order, error } = await supabase.from("orders").select("*").eq("id", orderId).maybeSingle();
      if (error || !order) throw new Error("Order not found");
      const { data: prof } = await supabase.from("profiles").select("first_name,last_name").eq("id", order.user_id).maybeSingle();
      const name = prof ? `${prof.first_name ?? ""} ${prof.last_name ?? ""}`.trim() : undefined;
      generateReceiptPdf(order as any, name, downloadTarget);
    } catch (e: any) {
      downloadTarget?.close();
      toast.error(e?.message ?? "Failed");
    }
  }

  const all = inbox ?? [];
  const q = query.trim().toLowerCase();
  const searched = q
    ? all.filter((m: any) => {
        const files = Array.isArray(m.admin_files) ? m.admin_files.map((f: any) => f?.name).join(" ") : "";
        const hay = [m.subject, m.body, m.category, m.cta_label, m.cta_href, files, new Date(m.created_at).toLocaleString()]
          .filter(Boolean).join(" ").toLowerCase();
        return hay.includes(q);
      })
    : all;
  const knownCategory = (category: unknown) => {
    const value = String(category ?? "").trim().toLowerCase();
    if (value.includes("revision")) return "revision";
    if (value.includes("receipt")) return "receipt";
    if (value.includes("delayed")) return "delayed";
    if (["task delivered", "task submitted", "submission", "delivered"].includes(value) || value.includes("submit")) return "submitted";
    return "others";
  };
  const messages = filter === "all" ? searched : searched.filter((m: any) => knownCategory(m.category) === filter);
  const filterLabels = { all: "All", submitted: "Task submitted", revision: "Revision Delivered", receipt: "Receipt", delayed: "Delayed Submission", others: "Others" } as const;
  const messageHref = (message: any) => {
    if (message.category !== "Delayed Submission") return message.cta_href;
    const orderId = String(message.cta_href ?? "").match(/^\/orders\/([^/?#]+)/)?.[1];
    return orderId ? `/orders#order-${orderId}` : message.cta_href;
  };

  return (
    <AppShell>
      <h1 className="font-display text-4xl">Messages</h1>
      <p className="mt-2 text-muted-foreground">Inbox notifications from Submit Tasks.</p>

      <div className="mt-5 grid grid-cols-1 gap-2 sm:grid-cols-[minmax(0,1fr)_auto]">
        <div className="relative min-w-0">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search messages, order ID, task title, category"
            className="pl-9"
            aria-label="Search messages"
          />
        </div>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="outline" className="min-w-0 justify-start sm:justify-center">
              <ListFilter className="mr-2 h-4 w-4 shrink-0" />
              <span className="truncate">{filterLabels[filter]}</span>
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            {(Object.entries(filterLabels) as Array<[keyof typeof filterLabels, string]>).map(([key, label]) => (
              <DropdownMenuItem key={key} onClick={() => setFilter(key)}>{label}</DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      <div className="mt-4 space-y-3">
        {messages.length === 0 && (
          <Card className="p-10 text-center text-sm text-muted-foreground">
            {q || filter !== "all" ? "No messages match your search or filter." : "No messages yet."}
          </Card>
        )}


        {messages.map((m: any) => {
          const isOpen = openId === m.id;
          const preview = cleanBody(m.body).replace(/\s+/g, " ").trim().slice(0, 120);
          const hasMore = cleanBody(m.body).length > 120;

          return (
            <Card key={m.id} className={`overflow-hidden ${!m.read_at ? "border-l-4 border-l-red-600 bg-red-500/10" : ""}`}>
              <button
                  type="button"
                  onClick={() => openMessage(m, isOpen)}
                  className="flex w-full min-w-0 items-start gap-3 p-4 text-left hover:bg-secondary/40"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      {m.category && (
                        <span
                          className="rounded-full px-2 py-0.5 text-xs font-medium text-white"
                          style={{ backgroundColor: m.color || "#3b82f6" }}
                        >
                          {m.category}
                        </span>
                      )}
                      {m.subject && <p className="font-semibold break-words">{m.subject}</p>}
                    </div>
                    {!isOpen && (
                      <p className="mt-1 line-clamp-2 text-sm text-muted-foreground break-words">
                        {preview}{hasMore ? "…" : ""}
                      </p>
                    )}
                    <p className="mt-1 text-xs text-muted-foreground">{new Date(m.created_at).toLocaleString()}</p>
                  </div>
                  {isOpen
                    ? <ChevronDown className="mt-1 h-4 w-4 shrink-0 text-muted-foreground" />
                    : <ChevronRight className="mt-1 h-4 w-4 shrink-0 text-muted-foreground" />}
                </button>
              {isOpen && (
                <div className="border-t border-border bg-secondary/20 p-4">
                  {m.category === WELCOME_CATEGORY ? (
                    <WelcomeWalkthrough />
                  ) : (
                  <p className="text-sm whitespace-pre-wrap break-words">{cleanBody(m.body)}</p>
                  )}

                  {Array.isArray(m.admin_files) && m.admin_files.length > 0 && (
                    <ul className="mt-3 space-y-1">
                      {m.admin_files.map((f: any, i: number) => (
                        <li key={i} className="grid grid-cols-1 gap-2 rounded-md border border-border bg-card p-2 text-sm sm:grid-cols-[minmax(0,1fr)_auto] sm:items-start">
                          <div className="flex min-w-0 items-start gap-2">
                            <FileIcon className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
                            <span className="min-w-0 break-words">{f.name}</span>
                          </div>
                          <Button size="sm" variant="outline" className="justify-self-start sm:justify-self-end" onClick={(event) => { event.stopPropagation(); download(f.path, f.name); }}>
                            <Download className="h-4 w-4 mr-1" /> Download
                          </Button>
                        </li>
                      ))}
                    </ul>
                  )}
                  {m.category === "Wallet Receipt" && (
                    <div className="mt-3 flex justify-end">
                      <Button size="sm" onClick={(event) => { event.stopPropagation(); downloadWalletReceipt(m); }}>
                        <Download className="h-4 w-4 mr-1" /> Download receipt (PDF)
                      </Button>
                    </div>
                  )}
                  {m.category === "Receipt" && m.cta_href && (
                    <div className="mt-3 flex justify-end">
                      <Button size="sm" onClick={(event) => { event.stopPropagation(); downloadReceipt(String(m.cta_href).replace(/^\/orders\//, "")); }}>
                        <Download className="h-4 w-4 mr-1" /> Download receipt (PDF)
                      </Button>
                    </div>
                  )}

                  {m.cta_label && m.cta_href && m.category !== "Receipt" && (
                    <div className="mt-3 flex justify-end">
                      <Button asChild size="sm">
                        <Link to={messageHref(m)}>{m.category === "Delayed Submission" ? "Take action" : m.cta_label}</Link>
                      </Button>
                    </div>
                  )}
                </div>
              )}
            </Card>
          );
        })}
      </div>

    </AppShell>
  );
}
