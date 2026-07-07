import { createFileRoute } from "@tanstack/react-router";
import { AppShell } from "@/components/AppShell";
import { Card } from "@/components/ui/card";
import { LifeBuoy, Mail } from "lucide-react";

export const Route = createFileRoute("/_authenticated/support")({
  head: () => ({ meta: [{ title: "Support — Submit Tasks" }] }),
  component: () => (
    <AppShell>
      <h1 className="font-display text-4xl">Support</h1>
      <Card className="mt-6 p-6 space-y-3">
        <LifeBuoy className="h-6 w-6 text-accent" />
        <p>Need help with an order? Send us a message directly inside the order — the admin team will reply there.</p>
        <p className="text-sm text-muted-foreground inline-flex items-center gap-2"><Mail className="h-4 w-4" /> support@submittasks.app</p>
      </Card>
    </AppShell>
  ),
});
