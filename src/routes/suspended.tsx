import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { ShieldAlert } from "lucide-react";

export const Route = createFileRoute("/suspended")({
  component: SuspendedPage,
  head: () => ({
    meta: [
      { title: "Account suspended · Submit Tasks" },
      { name: "description", content: "This Submit Tasks account is currently suspended. Contact the support team to review the suspension and restore access." },
      { property: "og:title", content: "Account suspended · Submit Tasks" },
      { property: "og:description", content: "This Submit Tasks account is suspended. Contact support to restore access." },
      { name: "robots", content: "noindex" },
    ],
  }),
});

function SuspendedPage() {
  const navigate = useNavigate();
  async function signOut() {
    await supabase.auth.signOut();
    navigate({ to: "/auth", replace: true });
  }
  return (
    <div className="min-h-screen flex items-center justify-center p-6">
      <Card className="max-w-md w-full p-8 text-center space-y-4">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-400">
          <ShieldAlert className="h-7 w-7" />
        </div>
        <h1 className="font-display text-2xl">Account suspended</h1>
        <p className="text-sm text-muted-foreground">
          Your account has been suspended. Please contact support for assistance.
        </p>
        <Button variant="outline" onClick={signOut} className="w-full">Sign out</Button>
      </Card>
    </div>
  );
}
