import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { adminListNotifications } from "@/lib/admin.functions";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Star, Bell, Bug, MessageSquare, ShoppingCart, RefreshCcw, LifeBuoy, Clock3, ShieldAlert } from "lucide-react";

import { useEffect, useMemo, useState } from "react";
import { cn } from "@/lib/utils";
import { StatusTag as StatusBadge } from "./admin.orders";

export const Route = createFileRoute("/_authenticated/admin/notifications")({
  head: () => ({ meta: [{ title: "Notifications · Admin" }, { name: "robots", content: "noindex" }] }),
  component: AdminNotificationsPage,
});

const SEEN_KEY = "admin_notif_seen";
const STAR_KEY = "admin_notif_starred";

function loadSet(key: string): Set<string> {
  if (typeof window === "undefined") return new Set();
  try { return new Set(JSON.parse(localStorage.getItem(key) ?? "[]")); } catch { return new Set(); }
}
function saveSet(key: string, s: Set<string>) {
  try { localStorage.setItem(key, JSON.stringify([...s])); } catch {}
}

const ICONS: Record<string, any> = {
  new_order: ShoppingCart,
  revision: RefreshCcw,
  support: LifeBuoy,
  bug_report: Bug,
  order_message: MessageSquare,
  extended: Clock3,
  security: ShieldAlert,
  task_review: Star,
};

function AdminNotificationsPage() {
  const fn = useServerFn(adminListNotifications);
  const { data, refetch } = useQuery({ queryKey: ["admin-notifications"], queryFn: () => fn(), refetchInterval: 30000 });
  const [tab, setTab] = useState<"all" | "unread" | "starred">("all");
  const [seen, setSeen] = useState<Set<string>>(() => loadSet(SEEN_KEY));
  const [starred, setStarred] = useState<Set<string>>(() => loadSet(STAR_KEY));

  useEffect(() => { saveSet(SEEN_KEY, seen); try { window.dispatchEvent(new Event("admin-notif-seen")); } catch {} }, [seen]);
  useEffect(() => { saveSet(STAR_KEY, starred); }, [starred]);

  const items = data ?? [];
  const filtered = useMemo(() => {
    if (tab === "unread") return items.filter((i: any) => !seen.has(i.key));
    if (tab === "starred") return items.filter((i: any) => starred.has(i.key));
    return items;
  }, [items, tab, seen, starred]);

  function toggleStar(key: string) {
    setStarred(prev => { const n = new Set(prev); n.has(key) ? n.delete(key) : n.add(key); return n; });
  }
  function markSeen(key: string) {
    setSeen(prev => prev.has(key) ? prev : new Set(prev).add(key));
  }

  const unreadCount = items.filter((i: any) => !seen.has(i.key)).length;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Bell className="h-5 w-5" />
          <h2 className="font-display text-2xl">Notifications</h2>
          {unreadCount > 0 && <span className="rounded-full bg-red-500 text-white text-xs px-2 py-0.5">{unreadCount} new</span>}
        </div>
        <div className="flex gap-2">
          {(["all", "unread", "starred"] as const).map(t => (
            <Button key={t} variant={tab === t ? "default" : "outline"} size="sm" onClick={() => setTab(t)}>
              {t[0].toUpperCase() + t.slice(1)}
            </Button>
          ))}
          <Button variant="outline" size="sm" onClick={() => refetch()}>Refresh</Button>
        </div>
      </div>

      <Card className="divide-y divide-border">
        {filtered.length === 0 && <p className="p-10 text-center text-sm text-muted-foreground">Nothing here yet.</p>}
        {filtered.map((n: any) => {
          const Icon = ICONS[n.kind] ?? Bell;
          const isNew = !seen.has(n.key);
          const isStar = starred.has(n.key);
          return (
            <div key={n.key} className={cn("flex items-start gap-3 p-4", isNew && "bg-red-500/5")}>
              <Link
                to={n.href}
                search={{ from: "notifications", ...(n.search ?? {}) } as any}
                onClick={() => markSeen(n.key)}
                className="flex flex-1 items-start gap-3 min-w-0 cursor-pointer"
              >
                <div className={cn("mt-0.5 rounded-md p-2 shrink-0", isNew ? "bg-red-500/10 text-red-500" : "bg-secondary text-muted-foreground")}>
                  <Icon className="h-4 w-4" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <p className={cn("font-medium truncate", isNew && "text-red-500")}>{n.title}</p>
                    {n.status && <StatusBadge status={n.status} />}
                    <span className="text-xs text-muted-foreground shrink-0">{new Date(n.at).toLocaleString()}</span>
                  </div>
                  {n.body && <p className="mt-0.5 text-sm text-muted-foreground line-clamp-2">{n.body}</p>}
                </div>
              </Link>
              <button onClick={() => toggleStar(n.key)} aria-label="Star" className={cn("p-1 shrink-0", isStar ? "text-yellow-500" : "text-muted-foreground hover:text-foreground")}>
                <Star className={cn("h-4 w-4", isStar && "fill-current")} />
              </button>
            </div>
          );
        })}
      </Card>
    </div>
  );
}
