import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState, type ReactNode } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  adminListSecurityUsers, adminGetUserSecurityDetail, adminTerminateSession, adminSuspendUser, adminTerminateAllSessions,
  adminListSecurityAlerts, adminResolveSecurityAlert, adminBlockSecurityAlertIp,
} from "@/lib/security.functions";
import { toast } from "sonner";
import { ChevronLeft, ShieldOff, LogOut, MonitorSmartphone, MapPin, Network, Clock, ShieldAlert, Ban, CheckCircle2 } from "lucide-react";

export const Route = createFileRoute("/_authenticated/admin/security")({
  head: () => ({ meta: [{ title: "Security · Admin" }, { name: "robots", content: "noindex" }] }),
  component: SecurityPage,
});

function SecurityPage() {
  const [tab, setTab] = useState<"alerts" | "user" | "admin">("alerts");
  const [selected, setSelected] = useState<{ userId: string | null; credentialId: string | null } | null>(null);

  return (
    <div>
      <div className="flex gap-2 mb-4">
        <Button variant={tab === "alerts" ? "default" : "outline"} onClick={() => { setTab("alerts"); setSelected(null); }}>Alerts</Button>
        <Button variant={tab === "user" ? "default" : "outline"} onClick={() => { setTab("user"); setSelected(null); }}>User</Button>
        <Button variant={tab === "admin" ? "default" : "outline"} onClick={() => { setTab("admin"); setSelected(null); }}>Admin</Button>
      </div>
      {tab === "alerts" ? <SecurityAlerts /> : selected ? (
        <DetailView selected={selected} kind={tab} onBack={() => setSelected(null)} />
      ) : (
        <ListView kind={tab} onSelect={setSelected} />
      )}
    </div>
  );
}

function SecurityAlerts() {
  const qc = useQueryClient();
  const list = useServerFn(adminListSecurityAlerts);
  const resolve = useServerFn(adminResolveSecurityAlert);
  const blockIp = useServerFn(adminBlockSecurityAlertIp);
  const suspend = useServerFn(adminSuspendUser);
  const { data = [], isLoading } = useQuery({ queryKey: ["security-alerts"], queryFn: () => list() });
  const [showAll, setShowAll] = useState(false);
  const [working, setWorking] = useState<string | null>(null);
  const visible = showAll ? data : data.slice(0, 3);

  async function act(alert: any, mode: "resolve" | "block" | "suspend") {
    if (mode === "suspend" && !window.confirm("Suspend this user and sign them out of every device?")) return;
    if (mode === "block" && !window.confirm("Block this IP address from signing in?")) return;
    setWorking(alert.id);
    try {
      if (mode === "block") await blockIp({ data: { alert_id: alert.id, ip: alert.ip } });
      else if (mode === "suspend") {
        await suspend({ data: { user_id: alert.user_id, suspend: true } });
        await resolve({ data: { alert_id: alert.id } });
      }
      else await resolve({ data: { alert_id: alert.id } });
      toast.success(mode === "block" ? "IP blocked" : mode === "suspend" ? "User suspended" : "Alert resolved");
      qc.invalidateQueries({ queryKey: ["security-alerts"] });
      qc.invalidateQueries({ queryKey: ["admin-notifications"] });
    } catch (error: any) { toast.error(error?.message ?? "Action failed"); }
    finally { setWorking(null); }
  }

  return (
    <Card className="p-4">
      <div className="flex items-center gap-2">
        <ShieldAlert className="h-5 w-5 text-destructive" />
        <h2 className="font-display text-xl">Security alerts</h2>
      </div>
      <p className="mt-1 text-sm text-muted-foreground">Failed sign-ins and new administrator devices are recorded here.</p>
      <div className="mt-4 space-y-3">
        {isLoading && <p className="text-sm text-muted-foreground">Loading alerts...</p>}
        {!isLoading && visible.length === 0 && <p className="text-sm text-muted-foreground">No security alerts.</p>}
        {visible.map((alert: any) => {
          const details = alert.details ?? {};
          return (
            <div key={alert.id} className={`rounded border p-4 ${alert.resolved_at ? "border-border opacity-60" : "border-destructive/40 bg-destructive/5"}`}>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-semibold break-words">{alert.title}</p>
                  <p className="mt-1 text-sm break-words">{alert.body}</p>
                  <p className="mt-2 text-xs text-muted-foreground">{new Date(alert.created_at).toLocaleString()}</p>
                </div>
                <span className="rounded-full bg-destructive/10 px-2 py-0.5 text-xs font-medium text-destructive">{alert.priority}</span>
              </div>
              <div className="mt-3 grid gap-2 text-xs sm:grid-cols-2">
                <p><span className="text-muted-foreground">IP:</span> {alert.ip ?? "Unknown"}</p>
                <p><span className="text-muted-foreground">Device:</span> {details.device ?? "Unknown"}, {details.browser ?? "Unknown"}</p>
                <p><span className="text-muted-foreground">Name:</span> {[details.first_name, details.last_name].filter(Boolean).join(" ") || "Unknown"}</p>
                <p><span className="text-muted-foreground">Email:</span> {details.email ?? "Unknown"}</p>
                <p><span className="text-muted-foreground">Country:</span> {details.country ?? "Unknown"}</p>
                <p><span className="text-muted-foreground">Phone:</span> {details.phone ?? "Unknown"}</p>
              </div>
              {!alert.resolved_at && (
                <div className="mt-3 flex flex-wrap gap-2">
                  <Button size="sm" variant="outline" disabled={working === alert.id} onClick={() => act(alert, "resolve")}>
                    <CheckCircle2 className="h-4 w-4" /> Resolve
                  </Button>
                  {alert.ip && <Button size="sm" variant="destructive" disabled={working === alert.id} onClick={() => act(alert, "block")}><Ban className="h-4 w-4" /> Block IP</Button>}
                  {alert.user_id && <Button size="sm" variant="destructive" disabled={working === alert.id} onClick={() => act(alert, "suspend")}><ShieldOff className="h-4 w-4" /> Suspend user</Button>}
                </div>
              )}
            </div>
          );
        })}
      </div>
      {data.length > 3 && <Button className="mt-3 border-destructive text-destructive hover:bg-destructive/10 hover:text-destructive" variant="outline" size="sm" onClick={() => setShowAll((value) => !value)}>{showAll ? "Minimize" : `See all (${data.length})`}</Button>}
    </Card>
  );
}

function statusColor(s: string) {
  if (s === "suspended") return "bg-red-500/10 text-red-600 dark:text-red-400";
  if (s === "deactivated") return "bg-zinc-500/10 text-zinc-500";
  return "bg-green-500/10 text-green-600 dark:text-green-400";
}

function ListView({ kind, onSelect }: { kind: "user" | "admin"; onSelect: (row: { userId: string | null; credentialId: string | null }) => void }) {
  const fn = useServerFn(adminListSecurityUsers);
  const { data, isLoading, isFetching, error } = useQuery({ queryKey: ["security-list", kind], queryFn: () => fn({ data: { kind } }) });
  const rows = data?.rows ?? [];
  const ownerId = data?.owner_id;
  return (
    <Card className="p-4">
      <h2 className="font-display text-xl mb-3">{kind === "admin" ? "Admin" : "User"}</h2>
      <div className="divide-y divide-border">
        {(isLoading || isFetching) && <p className="text-sm text-muted-foreground py-4">Loading {kind === "admin" ? "admin" : "user"} records…</p>}
        {error && <p className="text-sm text-destructive py-4">Could not load {kind === "admin" ? "admin" : "user"} records. Please refresh and try again.</p>}
        {data?.denied && <p className="text-sm text-destructive py-4">Your admin access is still being verified. Unlock the admin panel again, then return to Security.</p>}
        {!isLoading && !isFetching && !error && !data?.denied && rows.length === 0 && <p className="text-sm text-muted-foreground py-4">No {kind === "admin" ? "admin" : "user"} records yet.</p>}
        {rows.map((u: any) => (
          <button key={`${u.kind}-${u.credential_id ?? u.user_id ?? u.id}`} onClick={() => onSelect({ userId: u.user_id ?? null, credentialId: u.credential_id ?? null })}
            className="w-full flex items-center justify-between gap-3 py-3 text-left hover:bg-secondary/40 rounded px-2">
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-medium">{kind === "admin" ? (u.admin_username ?? u.first_name) : `${u.first_name ?? ""} ${u.last_name ?? ""}`.trim() || u.email || u.user_code}</span>
                {u.user_id === ownerId && <span className="rounded-full bg-amber-500/10 text-amber-600 px-2 py-0.5 text-xs">Owner · AJ101</span>}
                {u.is_admin && kind === "user" && <span className="rounded-full bg-primary/10 text-primary px-2 py-0.5 text-xs">Admin</span>}
                <span className={`rounded-full px-2 py-0.5 text-xs ${statusColor(u.status ?? "active")}`}>{u.status ?? "active"}</span>
              </div>
              <div className="text-xs text-muted-foreground truncate">
                {u.email ?? "No linked app account"} · <span className="font-mono">{kind === "admin" ? (u.admin_username ?? u.user_code) : u.user_code}</span> · Last seen: {u.last_seen ? new Date(u.last_seen).toLocaleString() : "—"}
              </div>
            </div>
          </button>
        ))}
      </div>
    </Card>
  );
}

function uniqueValues(values: Array<string | null | undefined>) {
  return Array.from(new Set(values.filter(Boolean) as string[]));
}

function DetailView({ selected, kind, onBack }: { selected: { userId: string | null; credentialId: string | null }; kind: "user" | "admin"; onBack: () => void }) {
  const qc = useQueryClient();
  const fn = useServerFn(adminGetUserSecurityDetail);
  const terminate = useServerFn(adminTerminateSession);
  const terminateAll = useServerFn(adminTerminateAllSessions);
  const suspend = useServerFn(adminSuspendUser);
  const listFn = useServerFn(adminListSecurityUsers);
  const { data: listData } = useQuery({ queryKey: ["security-list", kind], queryFn: () => listFn({ data: { kind } }) });
  const ownerId = listData?.owner_id;
  const userId = selected.userId;
  const isOwner = !!userId && ownerId === userId;

  const { data } = useQuery({
    queryKey: ["security-detail", selected.userId, selected.credentialId],
    queryFn: () => fn({ data: { user_id: selected.userId, credential_id: selected.credentialId } }),
  });
  const p = data?.profile;
  const authUser = data?.auth_user;
  const credential = data?.credential;
  const sessions = data?.sessions ?? [];
  const activity = data?.activity ?? [];
  const activeSessions = sessions.filter((s: any) => !s.terminated_at);
  const latestSession = sessions[0];
  const ipAddresses = uniqueValues(sessions.map((s: any) => s.ip));
  const previousIps = latestSession ? ipAddresses.filter((ip) => ip !== latestSession.ip) : ipAddresses;
  const devices = uniqueValues(sessions.map((s: any) => [s.device_name, s.device_type, s.browser].filter(Boolean).join(" · ")));
  const displayName = kind === "admin"
    ? (credential?.username ?? (`${p?.first_name ?? ""} ${p?.last_name ?? ""}`.trim() || authUser?.email || "Admin"))
    : (`${p?.first_name ?? authUser?.user_metadata?.first_name ?? ""} ${p?.last_name ?? authUser?.user_metadata?.last_name ?? ""}`.trim() || p?.email || authUser?.email || "User");
  const email = p?.email ?? authUser?.email ?? null;
  const firstLogin = sessions.length ? sessions[sessions.length - 1]?.first_seen : (p?.created_at ?? authUser?.created_at ?? credential?.created_at);
  const lastLogin = latestSession?.last_seen ?? null;
  const [confirmSession, setConfirmSession] = useState<any>(null);
  const [confirmSuspend, setConfirmSuspend] = useState(false);
  const [confirmTerminateAll, setConfirmTerminateAll] = useState(false);

  async function doTerminate() {
    if (!confirmSession || !userId) return;
    try {
      await terminate({ data: { session_id: confirmSession.id, target_user_id: userId } });
      toast.success("Session terminated");
      qc.invalidateQueries({ queryKey: ["security-detail", selected.userId, selected.credentialId] });
    } catch (e: any) { toast.error(e?.message ?? "Failed"); }
    setConfirmSession(null);
  }
  async function doSuspend() {
    if (!userId) return;
    try {
      await suspend({ data: { user_id: userId, suspend: (p?.status ?? "active") !== "suspended" } });
      toast.success("Updated");
      qc.invalidateQueries({ queryKey: ["security-detail", selected.userId, selected.credentialId] });
      qc.invalidateQueries({ queryKey: ["security-list", kind] });
    } catch (e: any) { toast.error(e?.message ?? "Failed"); }
    setConfirmSuspend(false);
  }
  async function doTerminateAll() {
    if (!userId) return;
    try {
      await terminateAll({ data: { target_user_id: userId } });
      toast.success("All sessions terminated");
      qc.invalidateQueries({ queryKey: ["security-detail", selected.userId, selected.credentialId] });
    } catch (e: any) { toast.error(e?.message ?? "Failed"); }
    setConfirmTerminateAll(false);
  }

  return (
    <div className="space-y-4">
      <Button variant="ghost" onClick={onBack}><ChevronLeft className="h-4 w-4 mr-1" />Back</Button>

      <Card className="p-4">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div>
            <h2 className="font-display text-2xl">{displayName}</h2>
            <p className="text-sm text-muted-foreground">{email ?? "No linked app account"} · <span className="font-mono">{kind === "admin" ? (credential?.username ?? p?.user_code ?? "—") : (p?.user_code ?? "—")}</span></p>
            <div className="mt-1 flex gap-2 items-center">
              <span className={`rounded-full px-2 py-0.5 text-xs ${statusColor(p?.status ?? "active")}`}>{p?.status ?? "active"}</span>
              {isOwner && <span className="rounded-full bg-amber-500/10 text-amber-600 px-2 py-0.5 text-xs">Protected · AJ101</span>}
            </div>
          </div>
          {!!userId && !isOwner && (
            <div className="flex gap-2 flex-wrap">
              <Button variant="outline" onClick={() => setConfirmTerminateAll(true)}>
                <LogOut className="h-4 w-4 mr-1" />Terminate sessions
              </Button>
              <Button variant="destructive" onClick={() => setConfirmSuspend(true)}>
                <ShieldOff className="h-4 w-4 mr-1" />{p?.status === "suspended" ? "Unsuspend" : "Suspend"}
              </Button>
            </div>
          )}
        </div>
      </Card>

      <Card className="p-4">
        <h3 className="font-display text-lg mb-3">Security details</h3>
        <div className="grid gap-3 md:grid-cols-2">
          <InfoRow icon={<Network className="h-4 w-4" />} label="IP Address" value={latestSession?.ip ?? "—"} />
          <InfoRow icon={<Network className="h-4 w-4" />} label="Previous IP addresses" value={previousIps.length ? previousIps.join(", ") : "—"} />
          <InfoRow icon={<MapPin className="h-4 w-4" />} label="Country" value={latestSession?.country ?? p?.country ?? "—"} />
          <InfoRow icon={<MapPin className="h-4 w-4" />} label="City" value={latestSession?.city ?? "—"} />
          <InfoRow icon={<Network className="h-4 w-4" />} label="ISP" value={latestSession?.isp ?? "—"} />
          <InfoRow icon={<Clock className="h-4 w-4" />} label="Last seen" value={latestSession?.last_seen ? new Date(latestSession.last_seen).toLocaleString() : "—"} />
          <InfoRow icon={<MonitorSmartphone className="h-4 w-4" />} label="Device name" value={latestSession?.device_name ?? "—"} />
          <InfoRow icon={<MonitorSmartphone className="h-4 w-4" />} label="Device type" value={latestSession?.device_type ?? "—"} />
          <InfoRow icon={<MonitorSmartphone className="h-4 w-4" />} label="Browser" value={latestSession?.browser ?? "App / unknown"} />
          <InfoRow icon={<Clock className="h-4 w-4" />} label="First login date" value={firstLogin ? new Date(firstLogin).toLocaleString() : "—"} />
          <InfoRow icon={<Clock className="h-4 w-4" />} label="Last login date" value={lastLogin ? new Date(lastLogin).toLocaleString() : "—"} />
          <InfoRow icon={<MonitorSmartphone className="h-4 w-4" />} label="Number of devices logged in" value={String(devices.length)} />
        </div>
        <div className="mt-3 rounded border border-border p-3">
          <p className="text-xs font-medium text-muted-foreground mb-1">Remaining devices</p>
          <p className="text-sm">{devices.slice(1).length ? devices.slice(1).join("; ") : "—"}</p>
        </div>
      </Card>

      <Card className="p-4">
        <h3 className="font-display text-lg mb-2">All activity sessions ({activeSessions.length} active / {sessions.length} total)</h3>
        <SessionsList sessions={sessions} isOwner={isOwner} userId={userId} onTerminate={setConfirmSession} />
      </Card>

      {kind === "admin" && <ActivityLog activity={activity} />}

      <AlertDialog open={!!confirmSession} onOpenChange={(o) => !o && setConfirmSession(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Terminate this session?</AlertDialogTitle>
            <AlertDialogDescription>
              The selected session will be signed out. Are you sure?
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

      <AlertDialog open={confirmTerminateAll} onOpenChange={setConfirmTerminateAll}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Terminate all sessions?</AlertDialogTitle>
            <AlertDialogDescription>
              The user will be signed out on every device and forced to log in again. Are you sure?
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>No</AlertDialogCancel>
            <AlertDialogAction onClick={doTerminateAll}>Yes, terminate</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function InfoRow({ icon, label, value }: { icon: ReactNode; label: string; value: string }) {
  return (
    <div className="rounded border border-border p-3 min-w-0">
      <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
        {icon}<span>{label}</span>
      </div>
      <p className="mt-1 text-sm break-words">{value}</p>
    </div>
  );
}

function SessionsList({ sessions, isOwner, userId, onTerminate }: {
  sessions: any[]; isOwner: boolean; userId: string | null; onTerminate: (s: any) => void;
}) {
  const [showAll, setShowAll] = useState(false);
  if (sessions.length === 0) return <p className="text-sm text-muted-foreground">No recorded sessions yet.</p>;
  const visible = showAll ? sessions : sessions.slice(0, 3);
  return (
    <div className="space-y-2">
      {visible.map((s: any) => (
        <div key={s.id} className={`rounded border border-border p-3 text-sm ${s.terminated_at ? "opacity-60" : ""}`}>
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="min-w-0">
              <div className="font-medium break-words">{s.device_name} · {s.browser} · {s.device_type}</div>
              <div className="text-xs text-muted-foreground break-words">
                IP Address: <span className="font-mono">{s.ip ?? "—"}</span> · {[s.city, s.country].filter(Boolean).join(", ") || "Unknown"} · ISP: {s.isp ?? "—"}
              </div>
              <div className="text-xs text-muted-foreground">
                First: {new Date(s.first_seen).toLocaleString()} · Last: {new Date(s.last_seen).toLocaleString()}
                {s.terminated_at && <> · <span className="text-red-500">Terminated {new Date(s.terminated_at).toLocaleString()}</span></>}
              </div>
            </div>
            {!s.terminated_at && !!userId && !isOwner && (
              <Button size="sm" variant="outline" onClick={() => onTerminate(s)}>
                <LogOut className="h-3 w-3 mr-1" />Terminate
              </Button>
            )}
          </div>
        </div>
      ))}
      {sessions.length > 3 && (
        <Button variant="outline" size="sm" onClick={() => setShowAll(v => !v)} className="border-destructive text-destructive hover:bg-destructive/10 hover:text-destructive">
          {showAll ? "Minimize" : `See all (${sessions.length})`}
        </Button>
      )}
    </div>
  );
}

function ActivityLog({ activity }: { activity: any[] }) {
  const [showAll, setShowAll] = useState(false);
  const visible = showAll ? activity : activity.slice(0, 3);
  return (
    <Card className="p-4">
      <h3 className="font-display text-lg mb-2">Activity log</h3>
      <div className="space-y-1">
        {activity.length === 0 && <p className="text-sm text-muted-foreground">No activity recorded yet.</p>}
        {visible.map((a: any) => (
          <div key={a.id} className="text-sm border-b border-border py-2">
            <div className="flex justify-between gap-2 flex-wrap">
              <span className="font-medium break-words">{a.action}</span>
              <span className="text-xs text-muted-foreground">{new Date(a.created_at).toLocaleString()}</span>
            </div>
            {(a.target_type || a.target_id) && (
              <div className="text-xs text-muted-foreground break-words">
                {a.target_type}{a.target_id ? `: ${a.target_id}` : ""}
              </div>
            )}
            {a.details && <pre className="text-xs text-muted-foreground mt-1 whitespace-pre-wrap break-words">{JSON.stringify(a.details, null, 2)}</pre>}
          </div>
        ))}
      </div>
      {activity.length > 3 && (
        <div className="mt-2">
          <Button variant="outline" size="sm" onClick={() => setShowAll(v => !v)} className="border-destructive text-destructive hover:bg-destructive/10 hover:text-destructive">
            {showAll ? "Minimize" : `See all (${activity.length})`}
          </Button>
        </div>
      )}
    </Card>
  );
}
