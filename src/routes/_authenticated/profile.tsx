import { createFileRoute } from "@tanstack/react-router";
import { AppShell, useProfile } from "@/components/AppShell";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { useServerFn } from "@tanstack/react-start";
import { promoteSelfToAdmin } from "@/lib/admin.functions";
import { useQueryClient } from "@tanstack/react-query";

export const Route = createFileRoute("/_authenticated/profile")({
  head: () => ({ meta: [{ title: "Profile — Submit Tasks" }] }),
  component: ProfilePage,
});

function ProfilePage() {
  const { data: profile } = useProfile();
  const qc = useQueryClient();
  const promote = useServerFn(promoteSelfToAdmin);
  async function claimAdmin() {
    try { await promote(); toast.success("You are now an admin"); qc.invalidateQueries(); }
    catch (e: any) { toast.error(e?.message ?? "Only allowed when no admin exists"); }
  }
  return (
    <AppShell>
      <h1 className="font-display text-4xl">Profile</h1>
      <Card className="mt-6 p-6 space-y-2">
        <Row k="Name" v={`${profile?.first_name ?? ""} ${profile?.last_name ?? ""}`} />
        <Row k="Email" v={profile?.email} />
        <Row k="Country" v={profile?.country} />
        <Row k="Phone" v={profile?.phone} />
        <Row k="User ID" v={<span className="font-mono">{profile?.user_code}</span>} />
        <Row k="Role" v={profile?.is_admin ? "Administrator" : "Customer"} />
      </Card>
      {!profile?.is_admin && (
        <Card className="mt-6 p-6">
          <h3 className="font-display text-lg">Bootstrap admin</h3>
          <p className="text-sm text-muted-foreground">If no admin exists yet, you can claim the admin role for this workspace.</p>
          <Button className="mt-3" variant="outline" onClick={claimAdmin}>Claim admin role</Button>
        </Card>
      )}
    </AppShell>
  );
}
function Row({ k, v }: { k: string; v: React.ReactNode }) {
  return <div className="flex justify-between text-sm"><span className="text-muted-foreground">{k}</span><span>{v}</span></div>;
}
