import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { getMyPinStatus, verifyMyPin } from "@/lib/pin.functions";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Logo } from "@/components/Logo";
import { toast } from "sonner";

const STORAGE_KEY = "pin_verified_session_id";

/** Gates all authenticated pages with an optional 4-digit PIN. */
export function PinGate({ children }: { children: React.ReactNode }) {
  const getStatus = useServerFn(getMyPinStatus);
  const verify = useServerFn(verifyMyPin);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [verified, setVerified] = useState(false);
  const [pin, setPin] = useState("");
  const [busy, setBusy] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const { data: status } = useQuery({ queryKey: ["pin-status"], queryFn: () => getStatus() });

  useEffect(() => {
    let cancelled = false;
    supabase.auth.getSession().then(({ data }) => {
      if (cancelled) return;
      const id = data.session?.access_token?.slice(-16) ?? null;
      setSessionId(id);
      if (id) {
        const marker = typeof window !== "undefined" ? window.sessionStorage.getItem(STORAGE_KEY) : null;
        if (marker === id) setVerified(true);
      }
    });
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    if (status?.enabled && !verified) inputRef.current?.focus();
  }, [status, verified]);

  const enabled = !!status?.enabled;
  if (!enabled || verified) return <>{children}</>;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!/^\d{4}$/.test(pin)) { toast.error("Enter 4 digits"); return; }
    setBusy(true);
    try {
      await verify({ data: { pin } });
      if (sessionId) window.sessionStorage.setItem(STORAGE_KEY, sessionId);
      setVerified(true);
    } catch (e: any) {
      toast.error(e?.message ?? "Incorrect PIN");
      setPin("");
    } finally { setBusy(false); }
  }

  async function signOut() {
    await supabase.auth.signOut();
    window.location.href = "/auth";
  }

  return (
    <div className="fixed inset-0 z-[90] flex items-center justify-center bg-background">
      <form onSubmit={submit} className="mx-auto w-full max-w-sm px-6">
        <div className="flex justify-center mb-4"><Logo /></div>
        <h1 className="text-center font-display text-2xl">Enter your PIN</h1>
        <p className="mt-1 text-center text-sm text-muted-foreground">4-digit code to unlock Submit Tasks.</p>
        <input
          ref={inputRef}
          value={pin}
          onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, 4))}
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={4}
          className="mt-6 w-full rounded-md border border-input bg-background px-4 py-3 text-center text-2xl tracking-[0.6em]"
          aria-label="PIN"
        />
        <Button type="submit" className="mt-4 w-full" disabled={busy || pin.length !== 4}>
          {busy ? "Checking…" : "Unlock"}
        </Button>
        <div className="mt-4 text-center">
          <button type="button" onClick={signOut} className="text-xs text-muted-foreground hover:text-foreground underline">
            Sign out
          </button>
        </div>
      </form>
    </div>
  );
}
