import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { adminListAdmins, adminAddAdmin, adminDeleteAdmin } from "@/lib/admin.functions";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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
  const qc = useQueryClient();
  const { data } = useQuery({ queryKey: ["admin-admins"], queryFn: () => list() });
  const [u, setU] = useState("");
  const [p, setP] = useState("");
  const [busy, setBusy] = useState(false);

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

  async function remove(id: string) {
    if (!confirm("Remove this admin login?")) return;
    try { await del({ data: { id } }); toast.success("Removed"); qc.invalidateQueries({ queryKey: ["admin-admins"] }); }
    catch (err: any) { toast.error(err?.message ?? "Failed"); }
  }

  return (
    <div className="space-y-6">
      <Card className="p-5">
        <h2 className="font-display text-xl">Add admin</h2>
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
              <Button variant="outline" size="sm" onClick={() => remove(a.id)}>
                <Trash2 className="h-4 w-4 mr-1" /> Remove
              </Button>
            )}
          </div>
        ))}

        {(!data || data.length === 0) && <p className="p-10 text-center text-sm text-muted-foreground">No admin logins.</p>}
      </Card>
    </div>
  );
}
