import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { useEffect } from "react";
import { useServerFn } from "@tanstack/react-start";
import { supabase } from "@/integrations/supabase/client";
import { PinGate } from "@/components/PinGate";
import { PopupAdRenderer } from "@/components/PopupAdRenderer";
import { logSession } from "@/lib/security.functions";

export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  beforeLoad: async () => {
    const { data, error } = await supabase.auth.getUser();
    if (error || !data.user) throw redirect({ to: "/auth" });
    const { data: profile } = await supabase
      .from("profiles")
      .select("status")
      .eq("id", data.user.id)
      .maybeSingle();
    const status = (profile as any)?.status ?? "active";
    if (status === "suspended") throw redirect({ to: "/suspended" });
    return { user: data.user };
  },
  component: AuthedShell,
});

function AuthedShell() {
  const log = useServerFn(logSession);
  useEffect(() => {
    let cancelled = false;
    async function ping() {
      try {
        const stored = sessionStorage.getItem("st_session_id");
        const res = await log({ data: { session_id: stored ?? null } });
        if (!cancelled && res?.terminated) {
          sessionStorage.removeItem("st_session_id");
          await supabase.auth.signOut();
          return;
        }
        if (!cancelled && res?.session_id) sessionStorage.setItem("st_session_id", res.session_id);
      } catch { /* silent */ }
    }
    ping();
    const t = setInterval(ping, 5 * 60 * 1000); // heartbeat every 5m
    const onAuth = supabase.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_IN") { sessionStorage.removeItem("st_session_id"); ping(); }
    });
    return () => { cancelled = true; clearInterval(t); onAuth.data.subscription.unsubscribe(); };
  }, []); // eslint-disable-line
  return (
    <PinGate>
      <Outlet />
      <PopupAdRenderer />
    </PinGate>
  );
}
