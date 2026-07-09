import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  adminListAdmins, adminAddAdmin, adminDeleteAdmin,
  adminListJuniors, adminAddJunior, adminDeleteJunior,
} from "@/lib/admin.functions";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { useState } from "react";
import { toast } from "sonner";
import { Trash2 } from "lucide-react";
import { PasswordInput } from "@/components/PasswordInput";

export const Route = createFileRoute("/_authenticated/admin/admins")({
  component: AdminAdminsPage,
});

function AdminAdminsPage() {
  const list = useServerFn(adminListAdmins);
  const add = useServerFn(adminAddAdmin);
  const del = useServerFn(adminDeleteAdmin);
  const listJr = useServerFn(adminListJuniors);
  const addJr = useServerFn(adminAddJunior);
  const delJr = useServerFn(adminDeleteJunior);
  const qc = useQueryClient();

  const { data } = useQuery({ queryKey: ["admin-admins"], queryFn: () => list() });
  const { data: juniors } = useQuery({ queryKey: ["admin-juniors"], queryFn: () => listJr() });

  const [u, setU] = useState("");
  const [p, setP] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirmDelAdmin, setConfirmDelAdmin] = useState<{ id: string; username: string } | null>(null);

  const [ju, setJu] = useState("");
  const [jp, setJp] = useState("");
  const [busyJr, setBusyJr] = useState(false);
  const [confirmDelJr, setConfirmDelJr] = useState<{ id: string; username: string } | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (u.length < 3 || p.length < 8) { toast.error("Username ≥ 3, password ≥ 8"); return; }
    setBusy(true);
    try {
      await add({ data: { username: u, password: p } });
      toast.success("Admin added");
      setU(""); setP("");
      qc.invalidateQueries({ queryKey: ["admin-admins"] });
    } catch (err: any) { toast.error(err?.message ?? "Failed"); }
    finally { setBusy(false); }
  }

  async function doDelAdmin() {
    if (!confirmDelAdmin) return;
    try { await del({ data: { id: confirmDelAdmin.id } }); toast.success("Removed"); setConfirmDelAdmin(null); qc.invalidateQueries({ queryKey: ["admin-admins"] }); }
    catch (err: any) { toast.error(err?.message ?? "Failed"); }
  }

  async function submitJr(e: React.FormEvent) {
    e.preventDefault();
    if (ju.length < 3 || jp.length < 8) { toast.error("Username ≥ 3 (letters, numbers, . _ -), password ≥ 8"); return; }
    setBusyJr(true);
    try {
      const res: any = await addJr({ data: { username: ju, password: jp } });
      toast.success(`Junior admin added. Sign-in email: ${res.email}`);
      setJu(""); setJp("");
      qc.invalidateQueries({ queryKey: ["admin-juniors"] });
    } catch (err: any) { toast.error(err?.message ?? "Failed"); }
    finally { setBusyJr(false); }
  }

  async function doDelJr() {
    if (!confirmDelJr) return;
    try { await delJr({ data: { userId: confirmDelJr.id } }); toast.success("Junior admin removed"); setConfirmDelJr(null); qc.invalidateQueries({ queryKey: ["admin-juniors"] }); }
    catch (err: any) { toast.error(err?.message ?? "Failed"); }
  }

  return (
    <div className="space-y-8">
      {/* Full admins */}
      <section className="space-y-3">
        <h2 className="font-display text-2xl">Admins</h2>
        <Card className="p-5">
          <h3 className="font-medium">Add admin</h3>
          <p className="text-sm text-muted-foreground">Anyone with these credentials can unlock the admin panel.</p>
          <form onSubmit={submit} className="mt-4 grid gap-3 md:grid-cols-3">
            <div><Label>Username</Label><Input value={u} onChange={(e) => setU(e.target.value)} /></div>
            <div><Label>Password</Label><PasswordInput value={p} onChange={(e) => setP(e.target.value)} /></div>
            <div className="flex items-end"><Button type="submit" disabled={busy}>Add admin</Button></div>
          </form>
        </Card>

        <Card className="divide-y divide-border">
          {(data ?? []).map((a: any) => (
            <div key={a.id} className="flex items-center justify-between p-4">
              <div>
                <p className="font-medium">{a.username}{a.username === "AJ101" && <span className="ml-2 text-xs rounded bg-primary/10 text-primary px-1.5 py-0.5">Owner · protected</span>}</p>
                <p className="text-xs text-muted-foreground">Added {new Date(a.created_at).toLocaleDateString()}</p>
              </div>
              {a.username !== "AJ101" && (
                <Button variant="outline" size="sm" onClick={() => setConfirmDelAdmin({ id: a.id, username: a.username })}>
                  <Trash2 className="h-4 w-4 mr-1" /> Remove
                </Button>
              )}
            </div>
          ))}
          {(!data || data.length === 0) && <p className="p-10 text-center text-sm text-muted-foreground">No admin logins.</p>}
        </Card>
      </section>

      {/* Junior admins */}
      <section className="space-y-3">
        <h2 className="font-display text-2xl">Junior admins</h2>
        <p className="text-sm text-muted-foreground">Limited access: orders and notifications only. No prices, no user email, country, or phone.</p>
        <Card className="p-5">
          <h3 className="font-medium">Add junior admin</h3>
          <p className="text-sm text-muted-foreground">They sign in at the normal login screen using <span className="font-mono">username@junior.local</span> and this password.</p>
          <form onSubmit={submitJr} className="mt-4 grid gap-3 md:grid-cols-3">
            <div><Label>Username</Label><Input value={ju} onChange={(e) => setJu(e.target.value)} placeholder="e.g. joel" /></div>
            <div><Label>Password</Label><PasswordInput value={jp} onChange={(e) => setJp(e.target.value)} /></div>
            <div className="flex items-end"><Button type="submit" disabled={busyJr}>Add junior admin</Button></div>
          </form>
        </Card>

        <Card className="divide-y divide-border">
          {(juniors ?? []).map((j: any) => (
            <div key={j.id} className="flex items-center justify-between p-4">
              <div>
                <p className="font-medium">{j.username}</p>
                <p className="text-xs text-muted-foreground">Added {new Date(j.created_at).toLocaleDateString()}</p>
              </div>
              <Button variant="outline" size="sm" onClick={() => setConfirmDelJr({ id: j.id, username: j.username })}>
                <Trash2 className="h-4 w-4 mr-1" /> Remove
              </Button>
            </div>
          ))}
          {(!juniors || juniors.length === 0) && <p className="p-10 text-center text-sm text-muted-foreground">No junior admins yet.</p>}
        </Card>
      </section>

      <AlertDialog open={!!confirmDelAdmin} onOpenChange={(o) => !o && setConfirmDelAdmin(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remove this admin login?</AlertDialogTitle>
            <AlertDialogDescription>"{confirmDelAdmin?.username}" will no longer be able to unlock the admin panel.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>No</AlertDialogCancel>
            <AlertDialogAction onClick={(e) => { e.preventDefault(); doDelAdmin(); }}>Yes, remove</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={!!confirmDelJr} onOpenChange={(o) => !o && setConfirmDelJr(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remove this junior admin?</AlertDialogTitle>
            <AlertDialogDescription>"{confirmDelJr?.username}" will lose all access and cannot sign in again.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>No</AlertDialogCancel>
            <AlertDialogAction onClick={(e) => { e.preventDefault(); doDelJr(); }}>Yes, remove</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
