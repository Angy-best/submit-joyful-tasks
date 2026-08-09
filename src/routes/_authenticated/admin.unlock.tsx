import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { adminGateLogin } from "@/lib/admin.functions";
import { useState } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Lock } from "lucide-react";
import { toast } from "sonner";
import { PasswordInput } from "@/components/PasswordInput";

export const Route = createFileRoute("/_authenticated/admin/unlock")({
  component: AdminUnlockPage,
});

function AdminUnlockPage() {
  const login = useServerFn(adminGateLogin);
  const nav = useNavigate();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const result = await login({ data: { username, password } });
      if (!result.ok && result.force_reauth) {
        await import("@/integrations/supabase/client").then(({ supabase }) => supabase.auth.signOut());
        toast.error("Too many failed attempts. Please sign in again.");
        nav({ to: "/auth", replace: true });
        return;
      }
      toast.success("Unlocked");
      nav({ to: "/admin" });
    } catch (err: any) {
      toast.error(err?.message ?? "Failed");
    } finally { setBusy(false); }
  }

  return (
    <div className="mx-auto max-w-sm">
      <Card className="p-6">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-secondary">
          <Lock className="h-6 w-6" />
        </div>
        <h2 className="mt-4 text-center font-display text-2xl">Admin Sign-In</h2>
        <p className="mt-1 text-center text-sm text-muted-foreground">Enter your admin username and password.</p>
        <form className="mt-6 space-y-3" onSubmit={submit}>
          <div>
            <Label>Username</Label>
            <Input value={username} onChange={(e) => setUsername(e.target.value)} autoFocus />
          </div>
          <div>
            <Label>Password</Label>
            <PasswordInput value={password} onChange={(e) => setPassword(e.target.value)} />
          </div>
          <Button type="submit" className="w-full" disabled={busy}>{busy ? "Unlocking…" : "Unlock"}</Button>
        </form>
      </Card>
    </div>
  );
}
