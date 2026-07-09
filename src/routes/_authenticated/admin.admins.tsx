import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  adminListAdmins, adminAddAdmin, adminUpdateAdmin, adminDeleteAdmin,
  adminListJuniors, adminAddJunior, adminUpdateJunior, adminDeleteJunior,
} from "@/lib/admin.functions";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription,
} from "@/components/ui/dialog";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Trash2, Pencil, Eye, EyeOff, LogIn } from "lucide-react";
import { PasswordInput } from "@/components/PasswordInput";
import { supabase } from "@/integrations/supabase/client";
import { useNavigate } from "@tanstack/react-router";

export const Route = createFileRoute("/_authenticated/admin/admins")({
  component: AdminAdminsPage,
});

type Row = { id: string; username: string; password_plain?: string | null; created_at: string };

function CredentialCell({ username, password }: { username: string; password?: string | null }) {
  const [show, setShow] = useState(false);
  return (
    <div className="text-xs text-muted-foreground space-y-0.5">
      <p><span className="font-medium text-foreground">Username:</span> <span className="font-mono">{username}</span></p>
      <p className="flex items-center gap-2">
        <span className="font-medium text-foreground">Password:</span>
        <span className="font-mono">{password ? (show ? password : "•".repeat(Math.min(password.length, 12))) : <em>not stored</em>}</span>
        {password && (
          <button type="button" onClick={() => setShow((s) => !s)} className="text-primary hover:underline inline-flex items-center gap-1">
            {show ? <EyeOff className="h-3 w-3" /> : <Eye className="h-3 w-3" />} {show ? "hide" : "show"}
          </button>
        )}
      </p>
    </div>
  );
}

function AdminAdminsPage() {
  const list = useServerFn(adminListAdmins);
  const add = useServerFn(adminAddAdmin);
  const upd = useServerFn(adminUpdateAdmin);
  const del = useServerFn(adminDeleteAdmin);
  const listJr = useServerFn(adminListJuniors);
  const addJr = useServerFn(adminAddJunior);
  const updJr = useServerFn(adminUpdateJunior);
  const delJr = useServerFn(adminDeleteJunior);
  const qc = useQueryClient();

  const { data } = useQuery({ queryKey: ["admin-admins"], queryFn: () => list() });
  const { data: juniors } = useQuery({ queryKey: ["admin-juniors"], queryFn: () => listJr() });

  const [u, setU] = useState("");
  const [p, setP] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirmDelAdmin, setConfirmDelAdmin] = useState<Row | null>(null);
  const [editAdmin, setEditAdmin] = useState<Row | null>(null);

  const [ju, setJu] = useState("");
  const [jp, setJp] = useState("");
  const [busyJr, setBusyJr] = useState(false);
  const [confirmDelJr, setConfirmDelJr] = useState<Row | null>(null);
  const [editJr, setEditJr] = useState<Row | null>(null);
  const [signInAs, setSignInAs] = useState<Row | null>(null);
  const [signingInId, setSigningInId] = useState<string | null>(null);
  const navigate = useNavigate();

  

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

  async function signInJunior(jr: Row) {
    if (!jr.password_plain) { toast.error("Password is not stored for this junior admin. Edit and save a password first."); return; }
    setSigningInId(jr.id);
    try {
      // Stash the current admin session so we can hop back without re-entering the password.
      const { data: sess } = await supabase.auth.getSession();
      if (sess?.session?.access_token && sess?.session?.refresh_token) {
        window.sessionStorage.setItem(
          "admin_session_stash",
          JSON.stringify({ access_token: sess.session.access_token, refresh_token: sess.session.refresh_token }),
        );
      }
      const { error } = await supabase.auth.signInWithPassword({
        email: `${jr.username.toLowerCase()}@junior.local`,
        password: jr.password_plain,
      });
      if (error) { toast.error(error.message); return; }
      await qc.cancelQueries();
      qc.clear();
      setSignInAs(null);
      navigate({ to: "/admin/orders", replace: true });
    } catch (err: any) {
      toast.error(err?.message ?? "Failed to sign in");
    } finally {
      setSigningInId(null);
    }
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
          {(data ?? []).map((a: Row) => (
            <div key={a.id} className="flex items-start justify-between gap-4 p-4">
              <div className="min-w-0 flex-1">
                <p className="font-medium">
                  {a.username}
                  {a.username === "AJ101" && <span className="ml-2 text-xs rounded bg-primary/10 text-primary px-1.5 py-0.5">Owner · protected</span>}
                </p>
                <p className="text-xs text-muted-foreground mb-1">Added {new Date(a.created_at).toLocaleDateString()}</p>
                {a.username !== "AJ101" && <CredentialCell username={a.username} password={a.password_plain} />}
              </div>
              {a.username !== "AJ101" && (
                <div className="flex flex-col sm:flex-row gap-2 shrink-0">
                  <Button variant="outline" size="sm" onClick={() => setEditAdmin(a)}>
                    <Pencil className="h-4 w-4 mr-1" /> Edit
                  </Button>
                  <Button variant="outline" size="sm" onClick={() => setConfirmDelAdmin(a)}>
                    <Trash2 className="h-4 w-4 mr-1" /> Remove
                  </Button>
                </div>
              )}
            </div>
          ))}
          {(!data || data.length === 0) && <p className="p-10 text-center text-sm text-muted-foreground">No admin logins.</p>}
        </Card>
      </section>

      {/* Junior admins */}
      <section className="space-y-3">
        <div>
          <h2 className="font-display text-2xl">Junior admins</h2>
        </div>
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
          {(juniors ?? []).map((j: Row) => (
            <div key={j.id} className="flex items-start justify-between gap-4 p-4">
              <div className="min-w-0 flex-1">
                <p className="font-medium">{j.username}</p>
                <p className="text-xs text-muted-foreground mb-1">Added {new Date(j.created_at).toLocaleDateString()}</p>
                <CredentialCell username={j.username} password={j.password_plain} />
              </div>
              <div className="flex flex-col sm:flex-row gap-2 shrink-0">
                <Button variant="default" size="sm" onClick={() => setSignInAs(j)} disabled={!j.password_plain || signingInId === j.id}>
                  <LogIn className="h-4 w-4 mr-1" /> Sign in
                </Button>
                <Button variant="outline" size="sm" onClick={() => setEditJr(j)}>
                  <Pencil className="h-4 w-4 mr-1" /> Edit
                </Button>
                <Button variant="outline" size="sm" onClick={() => setConfirmDelJr(j)}>
                  <Trash2 className="h-4 w-4 mr-1" /> Remove
                </Button>
              </div>
            </div>
          ))}
          {(!juniors || juniors.length === 0) && <p className="p-10 text-center text-sm text-muted-foreground">No junior admins yet.</p>}
        </Card>
      </section>

      {/* Edit admin dialog */}
      <EditDialog
        open={!!editAdmin}
        title="Edit admin"
        row={editAdmin}
        onClose={() => setEditAdmin(null)}
        onSave={async (username, password) => {
          if (!editAdmin) return;
          await upd({ data: { id: editAdmin.id, username, password: password || undefined } });
          qc.invalidateQueries({ queryKey: ["admin-admins"] });
        }}
      />

      {/* Edit junior dialog */}
      <EditDialog
        open={!!editJr}
        title="Edit junior admin"
        row={editJr}
        onClose={() => setEditJr(null)}
        usernameHint="letters, numbers, . _ -"
        onSave={async (username, password) => {
          if (!editJr) return;
          await updJr({ data: { userId: editJr.id, username, password: password || undefined } });
          qc.invalidateQueries({ queryKey: ["admin-juniors"] });
        }}
      />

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

      <AlertDialog open={!!signInAs} onOpenChange={(o) => !o && setSignInAs(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Sign in as {signInAs?.username}?</AlertDialogTitle>
            <AlertDialogDescription>
              You will be signed out of the admin account and signed in as this junior admin.
              To return, sign out and log back in with your admin account.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>No</AlertDialogCancel>
            <AlertDialogAction
              onClick={async (e) => {
                e.preventDefault();
                const jr = signInAs;
                if (jr) await signInJunior(jr);
              }}
              disabled={!!signingInId}
            >
              Yes, sign in
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function EditDialog({
  open, title, row, onClose, onSave, usernameHint,
}: {
  open: boolean;
  title: string;
  row: Row | null;
  onClose: () => void;
  onSave: (username: string, password: string) => Promise<void>;
  usernameHint?: string;
}) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (open && row) { setUsername(row.username); setPassword(row.password_plain ?? ""); }
  }, [open, row?.id]);

  async function save() {
    if (username.length < 3) { toast.error("Username must be at least 3 characters"); return; }
    if (password && password.length < 8) { toast.error("Password must be at least 8 characters"); return; }
    setBusy(true);
    try {
      await onSave(username, password);
      toast.success("Saved");
      setPassword("");
      onClose();
    } catch (err: any) { toast.error(err?.message ?? "Failed"); }
    finally { setBusy(false); }
  }

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) { onClose(); setPassword(""); setUsername(""); } }}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>
            Current username and password are shown below. Change either one, then save.
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-3">
          <div>
            <Label>Username</Label>
            <Input value={username} onChange={(e) => setUsername(e.target.value)} />
            {usernameHint && <p className="text-xs text-muted-foreground mt-1">{usernameHint}</p>}
          </div>
          <div>
            <Label>Password</Label>
            <PasswordInput value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Enter password" />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => { onClose(); setPassword(""); setUsername(""); }}>Cancel</Button>
          <Button onClick={save} disabled={busy}>Save changes</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
