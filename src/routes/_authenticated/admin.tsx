import { createFileRoute, Link, Outlet, useLocation, redirect } from "@tanstack/react-router";
import { AppShell, useProfile } from "@/components/AppShell";
import { cn } from "@/lib/utils";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/_authenticated/admin")({
  beforeLoad: async () => {
    const { data } = await supabase.auth.getUser();
    const uid = data.user?.id;
    if (!uid) throw redirect({ to: "/auth" });
    const { data: roles } = await supabase.from("user_roles").select("role").eq("user_id", uid);
    if (!(roles ?? []).some(r => r.role === "admin")) throw redirect({ to: "/dashboard" });
  },
  head: () => ({ meta: [{ title: "Admin · Submit Tasks" }, { name: "robots", content: "noindex" }] }),
  component: AdminLayout,
});

const TABS = [
  { to: "/admin", label: "Overview" },
  { to: "/admin/orders", label: "Orders" },
  { to: "/admin/users", label: "Users" },
  { to: "/admin/services", label: "Services & Pricing" },
  { to: "/admin/broadcast", label: "Broadcast" },
  { to: "/admin/support", label: "Support" },
];


function AdminLayout() {
  const { pathname } = useLocation();
  useProfile();
  return (
    <AppShell>
      <div className="flex items-baseline justify-between">
        <h1 className="font-display text-4xl">Admin Panel</h1>
      </div>
      <div className="mt-4 flex gap-1 border-b border-border">
        {TABS.map(t => (
          <Link key={t.to} to={t.to} activeOptions={{ exact: t.to === "/admin" }}
            className={cn(
              "px-4 py-2 text-sm rounded-t-md",
              pathname === t.to || (t.to !== "/admin" && pathname.startsWith(t.to))
                ? "bg-card border border-b-0 border-border font-medium"
                : "text-muted-foreground hover:text-foreground",
            )}>
            {t.label}
          </Link>
        ))}
      </div>
      <div className="mt-6"><Outlet /></div>
    </AppShell>
  );
}
