import { createFileRoute } from "@tanstack/react-router";
import { AppShell, useProfile } from "@/components/AppShell";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "sonner";
import { useServerFn } from "@tanstack/react-start";
import { promoteSelfToAdmin } from "@/lib/admin.functions";
import { updateMyProfile } from "@/lib/profile.functions";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { COUNTRIES } from "@/lib/countries";

export const Route = createFileRoute("/_authenticated/profile")({
  head: () => ({ meta: [{ title: "Profile — Submit Tasks" }] }),
  component: ProfilePage,
});

function ProfilePage() {
  const { data: profile } = useProfile();
  const qc = useQueryClient();
  const promote = useServerFn(promoteSelfToAdmin);
  const saveProfile = useServerFn(updateMyProfile);
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({
    first_name: "", last_name: "", country: "", dial: "+1", phone_number: "",
  });

  useEffect(() => {
    if (!profile) return;
    // Split existing phone into dial + number if possible
    const phone: string = profile.phone ?? "";
    let dial = "+1"; let number = phone;
    const match = COUNTRIES.map(c => c.dial).sort((a, b) => b.length - a.length).find(d => phone.startsWith(d));
    if (match) { dial = match; number = phone.slice(match.length).trim(); }
    setForm({
      first_name: profile.first_name ?? "",
      last_name: profile.last_name ?? "",
      country: profile.country ?? "",
      dial,
      phone_number: number,
    });
  }, [profile]);

  async function claimAdmin() {
    try { await promote(); toast.success("You are now an admin"); qc.invalidateQueries(); }
    catch (e: any) { toast.error(e?.message ?? "Only allowed when no admin exists"); }
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!profile?.id) return;
    setBusy(true);
    const phone = form.phone_number ? `${form.dial} ${form.phone_number}`.trim() : "";
    try {
      await saveProfile({
        data: {
          first_name: form.first_name.trim() || null,
          last_name: form.last_name.trim() || null,
          country: form.country || null,
          phone: phone || null,
        },
      });
      toast.success("Profile updated");
      qc.invalidateQueries({ queryKey: ["profile"] });
    } catch (e: any) {
      toast.error(e?.message ?? "Could not save profile");
    } finally {
      setBusy(false);
    }
  }

  return (
    <AppShell>
      <h1 className="font-display text-4xl">Profile</h1>

      <Card className="mt-6 p-6">
        <form className="grid gap-4" onSubmit={save}>
          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <Label htmlFor="first_name">First name</Label>
              <Input id="first_name" value={form.first_name} onChange={(e) => setForm(f => ({ ...f, first_name: e.target.value }))} />
            </div>
            <div>
              <Label htmlFor="last_name">Last name</Label>
              <Input id="last_name" value={form.last_name} onChange={(e) => setForm(f => ({ ...f, last_name: e.target.value }))} />
            </div>
          </div>
          <div>
            <Label>Email</Label>
            <Input value={profile?.email ?? ""} disabled />
          </div>
          <div>
            <Label>Country</Label>
            <Select value={form.country} onValueChange={(v) => setForm(f => ({ ...f, country: v }))}>
              <SelectTrigger><SelectValue placeholder="Select country" /></SelectTrigger>
              <SelectContent className="max-h-[60vh]">
                {COUNTRIES.map(c => <SelectItem key={c.code} value={c.name}>{c.name}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label>Phone</Label>
            <div className="grid grid-cols-[140px_1fr] gap-2">
              <Select value={form.dial} onValueChange={(v) => setForm(f => ({ ...f, dial: v }))}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent className="max-h-[60vh]">
                  {COUNTRIES.map(c => <SelectItem key={c.code} value={c.dial}>{c.dial} {c.code}</SelectItem>)}
                </SelectContent>
              </Select>
              <Input inputMode="tel" placeholder="555 000 1234" value={form.phone_number} onChange={(e) => setForm(f => ({ ...f, phone_number: e.target.value }))} />
            </div>
          </div>
          <div className="flex items-center justify-between pt-2 text-sm">
            <div className="text-muted-foreground">User ID: <span className="font-mono text-foreground">{profile?.user_code}</span></div>
            <div className="text-muted-foreground">Role: <span className="text-foreground">{profile?.is_admin ? "Administrator" : "Customer"}</span></div>
          </div>
          <div className="flex justify-end">
            <Button type="submit" disabled={busy}>{busy ? "Saving…" : "Save changes"}</Button>
          </div>
        </form>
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
