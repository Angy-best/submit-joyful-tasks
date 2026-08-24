import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/PasswordInput";
import { Label } from "@/components/ui/label";


export const Route = createFileRoute("/reset-password")({
  head: () => ({
    meta: [
      { title: "Reset password · Submit Tasks" },
      { name: "description", content: "Choose a new password for your Submit Tasks account using the secure link sent to your email address." },
      { property: "og:title", content: "Reset password · Submit Tasks" },
      { property: "og:description", content: "Set a new password for your Submit Tasks account." },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: ResetPage,
});

function ResetPage() {
  const navigate = useNavigate();
  const [ok, setOk] = useState(false);
  useEffect(() => {
    const hash = typeof window !== "undefined" ? window.location.hash : "";
    if (hash.includes("type=recovery")) setOk(true);
  }, []);
  async function handle(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const password = String(new FormData(e.currentTarget).get("password") ?? "");
    if (password.length < 8) { toast.error("Minimum 8 characters"); return; }
    const { error } = await supabase.auth.updateUser({ password });
    if (error) { toast.error(error.message); return; }
    toast.success("Password updated");
    navigate({ to: "/dashboard", replace: true });
  }
  return (
    <div className="min-h-screen grid place-items-center px-6 bg-background">
      <form onSubmit={handle} className="w-full max-w-sm space-y-4 rounded-2xl border border-border bg-card p-8">
        <h1 className="font-display text-2xl">Set a new password</h1>
        {!ok && <p className="text-sm text-muted-foreground">Open this page from the reset email link.</p>}
        <div><Label htmlFor="password">New password</Label><PasswordInput id="password" name="password" required /></div>
        <Button type="submit" className="w-full">Update password</Button>
      </form>
    </div>
  );
}
