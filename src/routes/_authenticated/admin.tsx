import { createFileRoute, Link, Outlet, useLocation, redirect } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { AppShell, useProfile } from "@/components/AppShell";
import { cn } from "@/lib/utils";
import { supabase } from "@/integrations/supabase/client";
import { adminListNotifications } from "@/lib/admin.functions";
import { getAppSettings } from "@/lib/settings.functions";
import { useEffect, useRef, useState } from "react";

export const Route = createFileRoute("/_authenticated/admin")({
  beforeLoad: async ({ location }) => {
    const { data } = await supabase.auth.getUser();
    const uid = data.user?.id;
    if (!uid) throw redirect({ to: "/auth" });
    const { data: roles } = await supabase.from("user_roles").select("role").eq("user_id", uid);
    const roleList = (roles ?? []).map((r: any) => r.role);
    const isAdmin = roleList.includes("admin");
    if (!isAdmin && location.pathname !== "/admin/unlock") throw redirect({ to: "/dashboard" });

    if (isAdmin && location.pathname !== "/admin/unlock") {
      const { data: gate } = await supabase
        .from("admin_gate_sessions")
        .select("unlocked_until")
        .eq("user_id", uid)
        .maybeSingle();
      const unlocked = !!gate && new Date(gate.unlocked_until).getTime() > Date.now();
      if (!unlocked) throw redirect({ to: "/admin/unlock" });
    }
  },
  head: () => ({ meta: [{ title: "Admin · Submit Tasks" }, { name: "robots", content: "noindex" }] }),
  component: AdminLayout,
});

const TABS = [
  { to: "/admin", label: "Overview" },
  { to: "/admin/notifications", label: "Notifications" },
  { to: "/admin/orders", label: "Orders" },
  { to: "/admin/users", label: "Users" },
  { to: "/admin/services", label: "Services & Pricing" },
  { to: "/admin/broadcast", label: "Messages" },
  { to: "/admin/admins", label: "Admins" },
  { to: "/admin/support", label: "Support" },
  { to: "/admin/security", label: "Security" },
  { to: "/admin/settings", label: "Settings" },
];


function useAdminAlerts(notifications: any[] | undefined) {
  const loadSettings = useServerFn(getAppSettings);
  const { data: settings } = useQuery({ queryKey: ["app-settings"], queryFn: () => loadSettings(), staleTime: 60000 });
  const knownKeys = useRef<Set<string> | null>(null);
  useEffect(() => {
    if (!notifications) return;
    // First run: seed known keys; do not alert on the initial load.
    if (knownKeys.current === null) {
      knownKeys.current = new Set(notifications.map((n) => n.key));
      return;
    }
    const sounds = (settings?.notification_sounds ?? {}) as Record<string, string | null>;
    const fresh = notifications.filter((n) => !knownKeys.current!.has(n.key));
    for (const n of fresh) {
      knownKeys.current!.add(n.key);
      // Play sound (if configured for the kind). "new_order" has no dedicated sound.
      if (n.kind !== "new_order") {
        const path = sounds[n.kind];
        if (path) {
          supabase.storage.from("order-uploads").createSignedUrl(path, 300).then(({ data }) => {
            if (!data) return;
            const a = new Audio(data.signedUrl);
            a.play().catch(() => {});
          });
        }
      }
      // Browser push
      if ("Notification" in window && Notification.permission === "granted") {
        try { new Notification(n.title, { body: n.body || "" }); } catch {}
      }
    }
  }, [notifications, settings]);
}

function AdminLayout() {
  const { pathname } = useLocation();
  useProfile();
  const isUnlock = pathname === "/admin/unlock";
  const fn = useServerFn(adminListNotifications);
  const { data: notifications } = useQuery({ queryKey: ["admin-notifications"], queryFn: () => fn(), refetchInterval: 30000 });
  useAdminAlerts(notifications);
  const [seen, setSeen] = useState<Set<string>>(new Set());
  useEffect(() => {
    const read = () => {
      try { setSeen(new Set(JSON.parse(localStorage.getItem("admin_notif_seen") ?? "[]"))); } catch {}
    };
    read();
    window.addEventListener("storage", read);
    window.addEventListener("admin-notif-seen", read as any);
    return () => { window.removeEventListener("storage", read); window.removeEventListener("admin-notif-seen", read as any); };
  }, []);
  const unread = (notifications ?? []).filter((i: any) => !seen.has(i.key)).length;
  return (
    <AppShell>
      <div className="flex items-baseline justify-between">
        <h1 className="font-display text-4xl">Admin Panel</h1>
      </div>

      {!isUnlock && (
        <div className="mt-4 flex flex-wrap gap-1 border-b border-border">
          {TABS.map(t => {
            const isActive = pathname === t.to || (t.to !== "/admin" && pathname.startsWith(t.to));
            return (
              <Link key={t.to} to={t.to} activeOptions={{ exact: t.to === "/admin" }}
                className={cn(
                  "relative px-4 py-2 text-sm rounded-t-md inline-flex items-center gap-2",
                  isActive ? "bg-card border border-b-0 border-border font-medium" : "text-muted-foreground hover:text-foreground",
                )}>
                {t.label}
                {t.to === "/admin/notifications" && unread > 0 && (
                  <span className="inline-flex min-w-[1.25rem] h-5 items-center justify-center rounded-full bg-red-500 text-white text-[10px] px-1.5 font-semibold">{unread}</span>
                )}
              </Link>
            );
          })}
        </div>
      )}
      <div className="mt-6"><Outlet /></div>
    </AppShell>
  );
}
