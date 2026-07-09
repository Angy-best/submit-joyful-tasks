import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { PinGate } from "@/components/PinGate";
import { PopupAdRenderer } from "@/components/PopupAdRenderer";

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
  component: () => (
    <PinGate>
      <Outlet />
      <PopupAdRenderer />
    </PinGate>
  ),
});
