import { createFileRoute, Link, Outlet, useLocation, redirect } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { AppShell, useProfile } from "@/components/AppShell";
import { cn } from "@/lib/utils";
import { supabase } from "@/integrations/supabase/client";
import { adminListNotifications, getMyAdminRole } from "@/lib/admin.functions";
import { useEffect, useState } from "react";

export const Route = createFileRoute("/_authenticated/admin")({
  beforeLoad: async ({ location }) => {
    const { data } = await supabase.auth.getUser();
    const uid = data.user?.id;
    if (!uid) throw redirect({ to: "/auth" });
    const { data: roles } = await supabase.from("user_roles").select("role").eq("user_id", uid);
    const roleList = (roles ?? []).map((r: any) => r.role);
    const isAdmin = roleList.includes("admin");
    const isJunior = roleList.includes("junior_admin");
    if (!isAdmin && !isJunior) throw redirect({ to: "/dashboard" });

    if (isJunior && !isAdmin) {
      // Junior admins: allow orders + notifications only. Redirect elsewhere.
      const allowed = location.pathname.startsWith("/admin/orders") || location.pathname.startsWith("/admin/notifications");
      if (!allowed) throw redirect({ to: "/admin/orders" });
      return;
    }

    if (location.pathname !== "/admin/unlock") {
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
];

function useUnreadCount() {
  const fn = useServerFn(adminListNotifications);
  const { data } = useQuery({ queryKey: ["admin-notifications"], queryFn: () => fn(), refetchInterval: 30000 });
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
  return (data ?? []).filter((i: any) => !seen.has(i.key)).length;
}

function AdminLayout() {
  const { pathname } = useLocation();
  useProfile();
  const isUnlock = pathname === "/admin/unlock";
  const unread = useUnreadCount();
  const roleFn = useServerFn(getMyAdminRole);
  const { data: roleData } = useQuery({ queryKey: ["my-admin-role"], queryFn: () => roleFn() });
  const isJunior = roleData?.role === "junior_admin";
  const visibleTabs = isJunior ? TABS.filter(t => t.to === "/admin/orders" || t.to === "/admin/notifications") : TABS;
  return (
    <AppShell>
      <div className="flex items-baseline justify-between">
        <h1 className="font-display text-4xl">{isJunior ? "Junior admin panel" : "Admin Panel"}</h1>
      </div>

      {!isUnlock && (
        <div className="mt-4 flex flex-wrap gap-1 border-b border-border">
          {visibleTabs.map(t => {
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
