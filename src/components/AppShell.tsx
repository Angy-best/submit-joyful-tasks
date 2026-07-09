import { Link, useLocation, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { LayoutDashboard, Wallet, ShoppingBag, MessagesSquare, Settings, LifeBuoy, LogOut, Menu, ShieldCheck, Sparkles, Bell } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { cn } from "@/lib/utils";
import { useEffect, useState } from "react";
import { Logo, LogoMark } from "@/components/Logo";
import { AppPreferences } from "@/components/AppPreferences";
import { useServerFn } from "@tanstack/react-start";
import { unreadCount } from "@/lib/messages.functions";


export function useProfile() {
  return useQuery({
    queryKey: ["profile"],
    queryFn: async () => {
      const { data: userRes } = await supabase.auth.getUser();
      const uid = userRes.user?.id;
      if (!uid) return null;
      const [profileRes, rolesRes] = await Promise.all([
        supabase.from("profiles").select("*").eq("id", uid).maybeSingle(),
        supabase.from("user_roles").select("role").eq("user_id", uid),
      ]);
      return {
        ...(profileRes.data ?? {}),
        id: uid,
        email: userRes.user?.email ?? profileRes.data?.email,
        is_admin: (rolesRes.data ?? []).some((r) => r.role === "admin"),
        is_junior: (rolesRes.data ?? []).some((r) => r.role === "junior_admin"),
      } as any;
    },
  });
}

const NAV = [
  { to: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { to: "/services", label: "Order Now", icon: Sparkles },
  { to: "/orders", label: "My Orders", icon: ShoppingBag },
  { to: "/wallet", label: "Wallet", icon: Wallet },
  { to: "/messages", label: "Messages", icon: MessagesSquare },
  { to: "/support", label: "Support", icon: LifeBuoy },
  { to: "/profile", label: "Profile", icon: Settings },
];

const ADMIN_STASH_KEY = "admin_session_stash";

export function AppShell({ children }: { children: React.ReactNode }) {
  const { data: profile } = useProfile();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [hasStashedAdmin, setHasStashedAdmin] = useState(false);
  const fetchUnread = useServerFn(unreadCount);
  const { data: unread = 0 } = useQuery({
    queryKey: ["inbox-unread"],
    queryFn: () => fetchUnread(),
    enabled: !!profile?.id,
    refetchInterval: 30000,
  });

  useEffect(() => {
    if (typeof window === "undefined") return;
    setHasStashedAdmin(!!window.sessionStorage.getItem(ADMIN_STASH_KEY));
  }, [profile?.id]);

  async function signOut() {
    if (typeof window !== "undefined") window.sessionStorage.removeItem(ADMIN_STASH_KEY);
    await qc.cancelQueries();
    qc.clear();
    await supabase.auth.signOut();
    navigate({ to: "/auth", replace: true });
  }

  async function returnToAdmin() {
    if (typeof window === "undefined") return;
    const raw = window.sessionStorage.getItem(ADMIN_STASH_KEY);
    if (!raw) return;
    try {
      const { access_token, refresh_token } = JSON.parse(raw);
      const { error } = await supabase.auth.setSession({ access_token, refresh_token });
      if (error) throw error;
      window.sessionStorage.removeItem(ADMIN_STASH_KEY);
      await qc.cancelQueries();
      qc.clear();
      navigate({ to: "/admin", replace: true });
    } catch {
      // fallback: sign out to the login page
      window.sessionStorage.removeItem(ADMIN_STASH_KEY);
      await supabase.auth.signOut();
      navigate({ to: "/auth", replace: true });
    }
  }

  const initials = `${profile?.first_name?.[0] ?? ""}${profile?.last_name?.[0] ?? ""}`.toUpperCase() || "U";

  return (
    <div className="min-h-screen bg-background">
      <AppPreferences />
      <aside className={cn(
        "fixed inset-y-0 left-0 z-40 w-64 flex-col bg-sidebar text-sidebar-foreground border-r border-sidebar-border transition-transform lg:flex lg:translate-x-0",
        open ? "flex translate-x-0" : "hidden -translate-x-full",
      )}>
        <div className="flex items-center gap-2 px-6 py-6 border-b border-sidebar-border">
          <Logo />
        </div>
        <nav className="flex-1 space-y-1 p-3">
          {profile?.is_junior ? (
            <>
              <Link to="/admin/orders" onClick={() => setOpen(false)}
                className={cn(
                  "flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors",
                  pathname.startsWith("/admin/orders")
                    ? "bg-sidebar-accent text-sidebar-accent-foreground"
                    : "text-sidebar-foreground/80 hover:bg-sidebar-accent/60 hover:text-sidebar-accent-foreground",
                )}>
                <ShoppingBag className="h-5 w-5" /> Orders
              </Link>
              <Link to="/admin/notifications" onClick={() => setOpen(false)}
                className={cn(
                  "flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors",
                  pathname.startsWith("/admin/notifications")
                    ? "bg-sidebar-accent text-sidebar-accent-foreground"
                    : "text-sidebar-foreground/80 hover:bg-sidebar-accent/60 hover:text-sidebar-accent-foreground",
                )}>
                <Bell className="h-5 w-5" /> Notifications
              </Link>
            </>
          ) : (
            <>
              {NAV.map(({ to, label, icon: Icon }) => {
                const active = pathname === to || pathname.startsWith(to + "/");
                const showBadge = to === "/messages" && unread > 0;
                return (
                  <Link key={to} to={to} onClick={() => setOpen(false)}
                    className={cn(
                      "flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors",
                      active
                        ? "bg-sidebar-accent text-sidebar-accent-foreground"
                        : "text-sidebar-foreground/80 hover:bg-sidebar-accent/60 hover:text-sidebar-accent-foreground",
                    )}>
                    <Icon className={cn("h-5 w-5", active && "text-primary")} />
                    <span className="flex-1">{label}</span>
                    {showBadge && (
                      <span className="inline-flex min-w-[20px] items-center justify-center rounded-full bg-red-600 px-1.5 py-0.5 text-xs font-semibold text-white">
                        {unread > 99 ? "99+" : unread}
                      </span>
                    )}
                  </Link>
                );
              })}
              {profile?.is_admin && (
                <Link to="/admin" onClick={() => setOpen(false)}
                  className={cn(
                    "flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium mt-4 border-t border-sidebar-border pt-4",
                    pathname.startsWith("/admin") ? "bg-sidebar-accent text-sidebar-accent-foreground" : "text-sidebar-foreground/80 hover:bg-sidebar-accent/60",
                  )}>
                  <ShieldCheck className="h-5 w-5" /> Admin Panel
                </Link>
              )}
            </>
          )}
        </nav>

        <div className="border-t border-sidebar-border p-3 space-y-1">
          {hasStashedAdmin && (
            <button onClick={returnToAdmin} className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium bg-primary/10 text-primary hover:bg-primary/20">
              <ShieldCheck className="h-5 w-5" /> Return to admin
            </button>
          )}
          <button onClick={signOut} className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-sidebar-foreground/80 hover:bg-sidebar-accent/60 hover:text-sidebar-accent-foreground">
            <LogOut className="h-5 w-5" /> Logout
          </button>
        </div>
      </aside>

      <div className="lg:pl-64">
        {/* Mobile top bar */}
        <header className="flex items-center justify-between border-b border-border bg-primary px-4 py-3 text-primary-foreground lg:hidden">
          <button onClick={() => setOpen(!open)} aria-label="Menu"><Menu className="h-6 w-6" /></button>
          <div className="flex items-center gap-2">
            <LogoMark className="h-6 w-6" />
            <span className="font-bold">Submit Tasks</span>
          </div>
          <Link to="/messages" aria-label="Messages" className="relative">
            <Bell className="h-6 w-6" />
            {unread > 0 && (
              <span className="absolute -right-2 -top-2 inline-flex min-w-[18px] items-center justify-center rounded-full bg-red-600 px-1 py-0.5 text-[10px] font-semibold text-white">
                {unread > 99 ? "99+" : unread}
              </span>
            )}
          </Link>
        </header>
        {/* Desktop top bar */}
        <header className="hidden lg:flex items-center justify-end gap-4 border-b border-border bg-card px-8 py-4">
          <Link to="/messages" className="relative rounded-full p-2 hover:bg-secondary" aria-label="Notifications">
            <Bell className="h-5 w-5 text-foreground/70" />
            {unread > 0 && (
              <span className="absolute -right-1 -top-1 inline-flex min-w-[18px] items-center justify-center rounded-full bg-red-600 px-1 py-0.5 text-[10px] font-semibold text-white">
                {unread > 99 ? "99+" : unread}
              </span>
            )}
          </Link>
          {!profile?.is_junior && (
            <div className="flex items-center gap-3">
              <div className="grid h-9 w-9 place-items-center rounded-full bg-primary text-primary-foreground text-sm font-semibold">{initials}</div>
              <div className="text-sm">
                <p className="font-medium leading-tight">{profile?.first_name} {profile?.last_name}</p>
                <p className="text-xs text-muted-foreground">{profile?.user_code}</p>
              </div>
            </div>
          )}
        </header>
        <main className="mx-auto max-w-6xl px-4 py-6 md:px-8 md:py-10">
          {children}
        </main>
      </div>
    </div>
  );
}

