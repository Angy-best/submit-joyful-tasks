import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PasswordInput } from "@/components/PasswordInput";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { ArrowLeft, ShieldCheck, UserCog } from "lucide-react";

export const Route = createFileRoute("/staff-login")({
  head: () => ({ meta: [{ title: "Staff sign-in" }, { name: "robots", content: "noindex" }] }),
  component: StaffLoginPage,
});

type Mode = null | "admin" | "junior";

function StaffLoginPage() {
  const navigate = useNavigate();
  const [mode, setMode] = useState<Mode>(null);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!username || !password) { toast.error("Enter username and password"); return; }
    setBusy(true);
    try {
      const email = mode === "junior"
        ? `${username.trim().toLowerCase()}@junior.local`
        : username.trim();
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) throw error;
      navigate({ to: mode === "junior" ? "/admin/orders" : "/admin", replace: true });
    } catch (err: any) {
      toast.error(err?.message ?? "Sign-in failed");
    } finally { setBusy(false); }
  }

  return (
    <div className="mx-auto flex min-h-screen max-w-sm items-center px-4">
      <Card className="w-full p-6">
        {mode === null && (
          <>
            <h1 className="text-center font-display text-2xl">Staff sign-in</h1>
            <div className="mt-6 grid gap-3">
              <button
                onClick={() => setMode("admin")}
                className="flex items-center gap-3 rounded-lg border border-border p-4 text-left hover:bg-secondary"
              >
                <ShieldCheck className="h-6 w-6 text-primary" />
                <div>
                  <p className="font-medium">Admin panel</p>
                  <p className="text-xs text-muted-foreground">Full admin access</p>
                </div>
              </button>
              <button
                onClick={() => setMode("junior")}
                className="flex items-center gap-3 rounded-lg border border-border p-4 text-left hover:bg-secondary"
              >
                <UserCog className="h-6 w-6 text-primary" />
                <div>
                  <p className="font-medium">Junior admin</p>
                  <p className="text-xs text-muted-foreground">Orders view only</p>
                </div>
              </button>
            </div>
          </>
        )}

        {mode !== null && (
          <>
            <button onClick={() => setMode(null)} className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground">
              <ArrowLeft className="h-3 w-3" /> Back
            </button>
            <h1 className="mt-2 text-center font-display text-2xl">
              {mode === "admin" ? "Admin panel" : "Junior admin"}
            </h1>
            <form className="mt-6 space-y-3" onSubmit={submit}>
              <div>
                <Label>{mode === "admin" ? "Email" : "Username"}</Label>
                <Input
                  autoFocus
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder={mode === "admin" ? "you@example.com" : "e.g. joel"}
                />
              </div>
              <div>
                <Label>Password</Label>
                <PasswordInput value={password} onChange={(e) => setPassword(e.target.value)} />
              </div>
              <Button type="submit" className="w-full" disabled={busy}>
                {busy ? "Signing in…" : "Sign in"}
              </Button>
            </form>
          </>
        )}
      </Card>
    </div>
  );
}
