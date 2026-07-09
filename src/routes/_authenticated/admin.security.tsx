import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  adminListSecurityUsers, adminGetUserSecurityDetail, adminTerminateSession, adminSuspendUser,
} from "@/lib/security.functions";
import { toast } from "sonner";
import { ChevronLeft, ShieldOff, LogOut } from "lucide-react";

export const Route = createFileRoute("/_authenticated/admin/security")({
  head: () => ({ meta: [{ title: "Security · Admin" }, { name: "robots", content: "noindex" }] }),
  component: SecurityPage,
});

function SecurityPage() {
  const [tab, setTab] = useState<"user" | "admin">("user");
  const [selectedId, setSelectedId] = useState<string | null>(null);

  return (
    <div>
      <div className="flex gap-2 mb-4">
        <Button variant={tab === "user" ? "default" : "outline"} onClick={() => { setTab("user"); setSelectedId(null); }}>Users</Button>
        <Button variant={tab === "admin" ? "default" : "outline"} onClick={() => { setTab("admin"); setSelectedId(null); }}>Admins</Button>
      </div>
      {selectedId ? (
        <DetailView userId={selectedId} kind={tab} onBack={() => setSelectedId(null)} />
      ) : (
        <ListView kind={tab} onSelect={setSelectedId} />
      )}
    </div>
  );
}

function statusColor(s: string) {
  if (s === "suspended") return "bg-red-500/10 text-red-600 dark:text-red-400";
  if (s === "deactivated") return "bg-zinc-500/10 text-zinc-500";
  return "bg-green-500/10 text-green-600 dark:text-green-400";
}

function ListView({ kind, onSelect }: { kind: "user" | "admin"; onSelect: (id: string) => void }) {
  const fn = useServerFn(adminListSecurityUsers);
  const { data } = useQuery({ queryKey: ["security-list", kind], queryFn: () => fn({ data: { kind } }) });
  const rows = data?.rows ?? [];
  const ownerId = data?.owner_id;
  return (
    <Card className="p-4">
      <h2 className="font-display text-xl mb-3">{kind === "admin" ? "Admins" : "Users"}</h2>
      <div className="divide-y divide-border">
        {rows.length === 0 && <p className="text-sm text-muted-foreground py-4">No {kind === "admin" ? "admins" : "users"} yet.</p>}
        {rows.map((u: any) => (
          <button key={u.id} onClick={() => onSelect(u.id)}
            className="w-full flex items-center justify-between gap-3 py-3 text-left hover:bg-secondary/40 rounded px-2">
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-medium">{u.first_name} {u.last_name}</span>
                {u.id === ownerId && <span className="rounded-full bg-amber-500/10 text-amber-600 px-2 py-0.5 text-xs">Owner · AJ101</span>}
                <span className={`rounded-full px-2 py-0.5 text-xs ${statusColor(u.status ?? "active")}`}>{u.status ?? "active"}</span>
              </div>
              <div className="text-xs text-muted-foreground truncate">
                {u.email} · <span className="font-mono">{u.user_code}</span> · Last seen: {u.last_seen ? new Date(u.last_seen).toLocaleString() : "—"}
              </div>
            </div>
          </button>
        ))}
      </div>
    </Card>
  );
}

function DetailView({ userId, kind, onBack }: { userId: string; kind: "user" | "admin"; onBack: () => void }) {
  const qc = useQueryClient();
  const fn = useServerFn(adminGetUserSecurityDetail);
  const terminate = useServerFn(adminTerminateSession);
  const suspend = useServerFn(adminSuspendUser);
  const listFn = useServerFn(adminListSecurityUsers);
  const { data: listData } = useQuery({ queryKey: ["security-list", kind], queryFn: () => listFn({ data: { kind } }) });
  const ownerId = listData?.owner_id;
  const isOwner = ownerId === userId;

  const { data } = useQuery({ queryKey: ["security-detail", userId], queryFn: () => fn({ data: { user_id: userId } }) });
  const p = data?.profile;
  const sessions = data?.sessions ?? [];
  const activity = data?.activity ?? [];
  const activeSessions = sessions.filter((s: any) => !s.terminated_at);
  const [confirmSession, setConfirmSession] = useState<any>(null);
  const [confirmSuspend, setConfirmSuspend] = useState(false);

  async function doTerminate() {
    try {
      await terminate({ data: { session_id: confirmSession.id, target_user_id: userId } });
      toast.success("Session terminated");
      qc.invalidateQueries({ queryKey: ["security-detail", userId] });
    } catch (e: any) { toast.error(e?.message ?? "Failed"); }
    setConfirmSession(null);
  }
  async function doSuspend() {
    try {
      await suspend({ data: { user_id: userId, suspend: (p?.status ?? "active") !== "suspended" } });
      toast.success("Updated");
      qc.invalidateQueries({ queryKey: ["security-detail", userId] });
      qc.invalidateQueries({ queryKey: ["security-list", kind] });
    } catch (e: any) { toast.error(e?.message ?? "Failed"); }
    setConfirmSuspend(false);
  }

  return (
    <div className="space-y-4">
      <Button variant="ghost" onClick={onBack}><ChevronLeft className="h-4 w-4 mr-1" />Back</Button>

      <Card className="p-4">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div>
            <h2 className="font-display text-2xl">{p?.first_name} {p?.last_name}</h2>
            <p className="text-sm text-muted-foreground">{p?.email} · <span className="font-mono">{p?.user_code}</span></p>
            <div className="mt-1 flex gap-2 items-center">
              <span className={`rounded-full px-2 py-0.5 text-xs ${statusColor(p?.status ?? "active")}`}>{p?.status ?? "active"}</span>
              {isOwner && <span className="rounded-full bg-amber-500/10 text-amber-600 px-2 py-0.5 text-xs">Protected · AJ101</span>}
            </div>
          </div>
          {!isOwner && (
            <Button variant="destructive" onClick={() => setConfirmSuspend(true)}>
              <ShieldOff className="h-4 w-4 mr-1" />{p?.status === "suspended" ? "Unsuspend" : "Suspend"}
            </Button>
          )}
        </div>
      </Card>

      <Card className="p-4">
        <h3 className="font-display text-lg mb-2">Sessions ({activeSessions.length} active / {sessions.length} total)</h3>
        <div className="space-y-2">
          {sessions.length === 0 && <p className="text-sm text-muted-foreground">No recorded sessions yet.</p>}
          {sessions.map((s: any) => (
            <div key={s.id} className={`rounded border border-border p-3 text-sm ${s.terminated_at ? "opacity-60" : ""}`}>
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="min-w-0">
                  <div className="font-medium">{s.device_name} · {s.browser} · {s.device_type}</div>
                  <div className="text-xs text-muted-foreground">
                    IP: <span className="font-mono">{s.ip ?? "—"}</span> · {[s.city, s.country].filter(Boolean).join(", ") || "Unknown"} · ISP: {s.isp ?? "—"}
                  </div>
                  <div className="text-xs text-muted-foreground">
                    First: {new Date(s.first_seen).toLocaleString()} · Last: {new Date(s.last_seen).toLocaleString()}
                    {s.terminated_at && <> · <span className="text-red-500">Terminated {new Date(s.terminated_at).toLocaleString()}</span></>}
                  </div>
                </div>
                {!s.terminated_at && !isOwner && (
                  <Button size="sm" variant="outline" onClick={() => setConfirmSession(s)}>
                    <LogOut className="h-3 w-3 mr-1" />Terminate
                  </Button>
                )}
              </div>
            </div>
          ))}
        </div>
      </Card>

      {kind === "admin" && (
        <Card className="p-4">
          <h3 className="font-display text-lg mb-2">Activity log</h3>
          <div className="space-y-1 max-h-96 overflow-auto">
            {activity.length === 0 && <p className="text-sm text-muted-foreground">No activity recorded yet.</p>}
            {activity.map((a: any) => (
              <div key={a.id} className="text-sm border-b border-border py-2">
                <div className="flex justify-between gap-2 flex-wrap">
                  <span className="font-medium">{a.action}</span>
                  <span className="text-xs text-muted-foreground">{new Date(a.created_at).toLocaleString()}</span>
                </div>
                {(a.target_type || a.target_id) && (
                  <div className="text-xs text-muted-foreground">
                    {a.target_type}{a.target_id ? `: ${a.target_id}` : ""}
                  </div>
                )}
                {a.details && <pre className="text-xs text-muted-foreground mt-1 whitespace-pre-wrap">{JSON.stringify(a.details, null, 2)}</pre>}
              </div>
            ))}
          </div>
        </Card>
      )}

      <AlertDialog open={!!confirmSession} onOpenChange={(o) => !o && setConfirmSession(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Terminate this session?</AlertDialogTitle>
            <AlertDialogDescription>
              The user will be signed out on all devices immediately. Are you sure?
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>No</AlertDialogCancel>
            <AlertDialogAction onClick={doTerminate}>Yes, terminate</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={confirmSuspend} onOpenChange={setConfirmSuspend}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{p?.status === "suspended" ? "Unsuspend user?" : "Suspend user?"}</AlertDialogTitle>
            <AlertDialogDescription>
              {p?.status === "suspended"
                ? "The user will regain access to their account."
                : "The user will be locked out and signed out of all devices."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>No</AlertDialogCancel>
            <AlertDialogAction onClick={doSuspend}>Yes, confirm</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
