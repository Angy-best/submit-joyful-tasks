import { Link, useLocation, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { LayoutDashboard, Wallet, ShoppingBag, MessagesSquare, Settings, LifeBuoy, LogOut, Menu, ShieldCheck, Sparkles } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { cn } from "@/lib/utils";
import { useState } from "react";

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
      } as any;
    },
  });
}

const NAV = [
  { to: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { to: "/services", label: "Order Now", icon: Sparkles },
  { to: "/orders", label: "Order History", icon: ShoppingBag },
  { to: "/wallet", label: "Wallet", icon: Wallet },
  { to: "/messages", label: "Messages", icon: MessagesSquare },
  { to: "/support", label: "Support", icon: LifeBuoy },
  { to: "/profile", label: "Profile", icon: Settings },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const { data: profile } = useProfile();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);

  async function signOut() {
    await qc.cancelQueries();
    qc.clear();
    await supabase.auth.signOut();
    navigate({ to: "/auth", replace: true });
  }

  return (
    <div className="min-h-screen bg-background">
      <aside className={cn(
        "fixed inset-y-0 left-0 z-40 w-64 flex-col bg-sidebar text-sidebar-foreground transition-transform lg:flex lg:translate-x-0",
        open ? "flex translate-x-0" : "hidden -translate-x-full",
      )}>
        <div className="flex items-center gap-2 px-6 py-6 border-b border-sidebar-border">
          <span className="grid h-8 w-8 place-items-center rounded-md bg-sidebar-primary text-sidebar-primary-foreground font-semibold">S</span>
          <span className="font-display text-lg">Submit Tasks</span>
        </div>
        <nav className="flex-1 space-y-1 p-3">
          {NAV.map(({ to, label, icon: Icon }) => {
            const active = pathname === to || pathname.startsWith(to + "/");
            return (
              <Link key={to} to={to} onClick={() => setOpen(false)}
                className={cn(
                  "flex items-center gap-3 rounded-md px-3 py-2 text-sm transition-colors",
                  active ? "bg-sidebar-accent text-sidebar-accent-foreground" : "text-sidebar-foreground/70 hover:bg-sidebar-accent/60 hover:text-sidebar-accent-foreground",
                )}>
                <Icon className="h-4 w-4" /> {label}
              </Link>
            );
          })}
          {profile?.is_admin && (
            <Link to="/admin" onClick={() => setOpen(false)}
              className={cn(
                "flex items-center gap-3 rounded-md px-3 py-2 text-sm mt-4 border-t border-sidebar-border pt-4",
                pathname.startsWith("/admin") ? "bg-sidebar-accent text-sidebar-accent-foreground" : "text-sidebar-foreground/70 hover:bg-sidebar-accent/60",
              )}>
              <ShieldCheck className="h-4 w-4" /> Admin Panel
            </Link>
          )}
        </nav>
        <div className="border-t border-sidebar-border p-3">
          <div className="mb-2 px-3 text-xs text-sidebar-foreground/60">
            {profile?.first_name} {profile?.last_name}<br />
            <span className="opacity-70">{profile?.user_code}</span>
          </div>
          <button onClick={signOut} className="flex w-full items-center gap-3 rounded-md px-3 py-2 text-sm text-sidebar-foreground/70 hover:bg-sidebar-accent/60">
            <LogOut className="h-4 w-4" /> Sign out
          </button>
        </div>
      </aside>

      <div className="lg:pl-64">
        <header className="flex items-center justify-between border-b border-border bg-card/60 px-4 py-3 lg:hidden">
          <button onClick={() => setOpen(!open)} aria-label="Menu"><Menu className="h-5 w-5" /></button>
          <span className="font-display">Submit Tasks</span>
          <span className="text-sm text-muted-foreground">${Number(profile?.wallet_balance ?? 0).toFixed(2)}</span>
        </header>
        <main className="mx-auto max-w-6xl px-4 py-6 md:px-8 md:py-10">
          {children}
        </main>
      </div>
    </div>
  );
}
