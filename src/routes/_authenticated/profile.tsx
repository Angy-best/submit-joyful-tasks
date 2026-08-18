import { Link, createFileRoute } from "@tanstack/react-router";
import { AppShell, useProfile } from "@/components/AppShell";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/PasswordInput";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { SearchableSelect } from "@/components/SearchableSelect";
import { toast } from "sonner";
import { useServerFn } from "@tanstack/react-start";
import { promoteSelfToAdmin } from "@/lib/admin.functions";
import { updateMyProfile, updateMyPreferences, deactivateMyAccount, reactivateMyAccount, deleteMyAccount, sendContactChangeCode, changeMyContactDetail } from "@/lib/profile.functions";
import { submitMyReview } from "@/lib/reviews.functions";
import { Star } from "lucide-react";
import { ReferralProgramCard } from "@/components/ReferralProgramCard";


import { useRouter } from "@tanstack/react-router";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { setMyPin, disableMyPin, getMyPinStatus } from "@/lib/pin.functions";
import { useQuery } from "@tanstack/react-query";
import { createSupportTicket } from "@/lib/support.functions";
import { redeemMyWalletCreditCode } from "@/lib/wallet-credits.functions";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { COUNTRIES } from "@/lib/countries";
import { TRANSLATE_LANGUAGES } from "@/lib/translate-languages";
import { supabase } from "@/integrations/supabase/client";
import { Sun, Moon } from "lucide-react";
import { cn } from "@/lib/utils";


export const Route = createFileRoute("/_authenticated/profile")({
  head: () => ({ meta: [{ title: "Profile · Submit Tasks" }] }),
  component: ProfilePage,
});

function ProfilePage() {
  const { data: profile } = useProfile();
  const qc = useQueryClient();
  const promote = useServerFn(promoteSelfToAdmin);
  const saveProfile = useServerFn(updateMyProfile);
  const savePrefs = useServerFn(updateMyPreferences);
  const submitTicket = useServerFn(createSupportTicket);

  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({
    first_name: "", last_name: "", country: "", dial: "", phone_number: "",
  });

  const countryOptions = useMemo(
    () => COUNTRIES.map(c => ({ value: c.name, label: c.name, keywords: `${c.code} ${c.dial}` })),
    [],
  );
  const dialOptions = useMemo(
    () => COUNTRIES.map(c => ({ value: `${c.dial}|${c.code}`, label: `${c.dial} ${c.code}`, keywords: c.name })),
    [],
  );

  useEffect(() => {
    if (!profile) return;
    const phone: string = profile.phone ?? "";
    let dialStr = ""; let number = phone;
    const match = COUNTRIES.map(c => c.dial).sort((a, b) => b.length - a.length).find(d => phone.startsWith(d));
    if (match) { dialStr = match; number = phone.slice(match.length).trim(); }
    const countryEntry = COUNTRIES.find(c => c.name === (profile.country ?? ""));
    const dialCompound = dialStr && countryEntry && countryEntry.dial === dialStr
      ? `${dialStr}|${countryEntry.code}`
      : (dialStr ? (COUNTRIES.find(c => c.dial === dialStr)?.code ? `${dialStr}|${COUNTRIES.find(c => c.dial === dialStr)!.code}` : "") : "");
    setForm({
      first_name: profile.first_name ?? "",
      last_name: profile.last_name ?? "",
      country: profile.country ?? "",
      dial: dialCompound,
      phone_number: number,
    });
  }, [profile]);

  function pickCountry(name: string) {
    const c = COUNTRIES.find(c => c.name === name);
    setForm(f => ({ ...f, country: name, dial: c ? `${c.dial}|${c.code}` : f.dial }));
  }

  const lockedFirst = !!profile?.first_name;
  const lockedLast = !!profile?.last_name;
  const lockedCountry = !!profile?.country;
  const lockedPhone = !!profile?.phone;
  const allLocked = lockedFirst && lockedLast && lockedCountry && lockedPhone;

  async function claimAdmin() {
    try { await promote(); toast.success("You are now an admin"); qc.invalidateQueries(); }
    catch (e: any) { toast.error(e?.message ?? "Only allowed when no admin exists"); }
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!profile?.id) return;
    setBusy(true);
    const dialValue = form.dial.split("|")[0];
    const phone = form.phone_number ? `${dialValue} ${form.phone_number}`.trim() : "";
    try {
      await saveProfile({
        data: {
          first_name: lockedFirst ? null : (form.first_name.trim() || null),
          last_name: lockedLast ? null : (form.last_name.trim() || null),
          country: lockedCountry ? null : (form.country || null),
          phone: lockedPhone ? null : (phone || null),
        },
      });
      toast.success("Personal details saved. These are permanent.");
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

      {/* Personal details */}
      <Card className="mt-6 p-6">
        <h2 className="font-display text-xl">Personal details</h2>

        <form className="mt-4 grid gap-4" onSubmit={save}>
          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <Label htmlFor="first_name">First name</Label>
              <Input id="first_name" value={form.first_name} disabled={lockedFirst}
                onChange={(e) => setForm(f => ({ ...f, first_name: e.target.value }))} />
            </div>
            <div>
              <Label htmlFor="last_name">Last name</Label>
              <Input id="last_name" value={form.last_name} disabled={lockedLast}
                onChange={(e) => setForm(f => ({ ...f, last_name: e.target.value }))} />
            </div>
          </div>
          <div>
            <Label>Email</Label>
            <Input value={profile?.email ?? ""} disabled />
            <ChangeLink field="email" label="Email" current={profile?.email ?? ""} countryOptions={countryOptions} dialOptions={dialOptions} />
          </div>
          <div>
            <Label>Country</Label>
            <SearchableSelect
              value={form.country}
              onChange={pickCountry}
              options={countryOptions}
              placeholder="Select country"
              searchPlaceholder="Search country"
              disabled={lockedCountry}
            />
            {lockedCountry && (
              <ChangeLink field="country" label="Country" current={profile?.country ?? ""} countryOptions={countryOptions} dialOptions={dialOptions} />
            )}
          </div>
          <div>
            <Label>Phone</Label>
            <div className="grid grid-cols-[140px_1fr] gap-2">
              <SearchableSelect
                value={form.dial}
                onChange={(v) => setForm(f => ({ ...f, dial: v }))}
                options={dialOptions}
                placeholder="Code"
                searchPlaceholder="Search code"
                disabled={lockedPhone}
              />
              <Input inputMode="tel" placeholder="555 000 1234" value={form.phone_number} disabled={lockedPhone}
                onChange={(e) => setForm(f => ({ ...f, phone_number: e.target.value }))} />
            </div>
            {lockedPhone && (
              <ChangeLink field="phone" label="Phone" current={profile?.phone ?? ""} countryOptions={countryOptions} dialOptions={dialOptions} />
            )}
          </div>

          <div className="flex items-center justify-between pt-2 text-sm">
            <div className="text-muted-foreground">User ID: <span className="font-mono text-foreground">{profile?.user_code}</span></div>
            <div className="text-muted-foreground">Role: <span className="text-foreground">{profile?.is_admin ? "Administrator" : "Customer"}</span></div>
          </div>
          {!allLocked && (
            <div className="flex justify-end">
              <Button type="submit" disabled={busy}>{busy ? "Saving…" : "Save details"}</Button>
            </div>
          )}
        </form>
      </Card>

      <ChangePasswordCard email={profile?.email ?? ""} />
      <WalletCreditRedeemCard />
      <LanguageCard current={profile?.language ?? "English"} save={savePrefs} qc={qc} />
      <PersonalizationCard current={profile?.theme ?? "light"} save={savePrefs} qc={qc} />
      <TwoFactorPinCard />
      <ReportBugCard submit={submitTicket} />
      <DropReviewCard />
      <ReferralProgramCard />



      <DangerZoneCard status={(profile as any)?.status ?? "active"} />

      {!profile?.is_admin && (
        <Card className="mt-6 p-6">
          <h3 className="font-display text-lg">Bootstrap admin</h3>
          <p className="text-sm text-muted-foreground">If no admin exists yet, you can claim the admin role for this workspace.</p>
          <Button className="mt-3" variant="outline" onClick={claimAdmin}>Claim admin role</Button>
        </Card>
      )}

      <StaffGateCard />
    </AppShell>
  );
}

function StaffGateCard() {
  return (
    <div className="mt-8 flex justify-center pb-2">
      <Link
        to="/admin/unlock"
        className="text-[10px] font-medium text-muted-foreground/35 transition hover:text-muted-foreground"
        aria-label="Submit Tasks admin panel"
      >
        Submit Tasks
      </Link>
    </div>
  );
}


function DangerZoneCard({ status }: { status: string }) {
  const router = useRouter();
  const deactivate = useServerFn(deactivateMyAccount);
  const reactivate = useServerFn(reactivateMyAccount);
  const deleteAcct = useServerFn(deleteMyAccount);
  const [mode, setMode] = useState<null | "deactivate" | "reactivate" | "delete">(null);
  const [confirming, setConfirming] = useState(false);
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);

  const isDeactivated = status === "deactivated";

  function ask(next: "deactivate" | "reactivate" | "delete") {
    setMode(next);
    setConfirming(true);
  }

  async function proceed() {
    if (!mode || !password) { toast.error("Enter your password"); return; }
    setBusy(true);
    try {
      if (mode === "deactivate") { await deactivate({ data: { password } }); toast.success("Account deactivated"); }
      else if (mode === "reactivate") { await reactivate({ data: { password } }); toast.success("Account reactivated"); }
      else {
        await deleteAcct({ data: { password } });
        toast.success("Account deleted");
        await supabase.auth.signOut();
        router.navigate({ to: "/" });
        return;
      }
      setPassword("");
      setMode(null);
      window.location.reload();
    } catch (e: any) { toast.error(e?.message ?? "Failed"); }
    finally { setBusy(false); }
  }

  return (
    <Card className="mt-6 p-6 border-destructive/40">
      <h2 className="font-display text-xl text-destructive">Your account</h2>
      <p className="text-sm text-muted-foreground">
        {isDeactivated
          ? "Your account is currently deactivated. Reactivate it with your password to use ordering, funds, messages, and support again."
          : "Deactivate your account temporarily, or delete it permanently. Both require your login password."}
      </p>
      <div className="mt-4 flex flex-wrap gap-2">
        {isDeactivated ? (
          <Button variant="default" onClick={() => ask("reactivate")}>Reactivate account</Button>
        ) : (
          <Button variant="outline" onClick={() => ask("deactivate")}>Deactivate account</Button>
        )}
        <Button variant="destructive" onClick={() => ask("delete")}>Delete account</Button>
      </div>

      <AlertDialog open={confirming} onOpenChange={(o) => { setConfirming(o); if (!o) { setMode(null); setPassword(""); } }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {mode === "delete" && "Delete your account?"}
              {mode === "deactivate" && "Deactivate your account?"}
              {mode === "reactivate" && "Reactivate your account?"}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {mode === "delete" && "This is permanent. You will not be able to sign in again and your data will be marked deleted."}
              {mode === "deactivate" && "You can log back in and reactivate any time. While deactivated you cannot order tasks, add funds, report bugs, or receive admin messages."}
              {mode === "reactivate" && "Restore full access to your account."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="grid gap-2 py-2">
            <Label>Login password</Label>
            <PasswordInput value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" />
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>No, cancel</AlertDialogCancel>
            <AlertDialogAction disabled={busy} onClick={(e) => { e.preventDefault(); proceed(); }}>
              {busy ? "Working…" : "Yes, continue"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  );
}

function ChangePasswordCard({ email }: { email: string }) {
  const [open, setOpen] = useState(false);
  const [oldPw, setOldPw] = useState("");
  const [newPw, setNewPw] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [step, setStep] = useState<"current" | "new">("current");

  async function verifyCurrent(e: React.FormEvent) {
    e.preventDefault();
    if (!email) { toast.error("No email on file"); return; }
    setBusy(true);
    try {
      const { error } = await supabase.auth.signInWithPassword({ email, password: oldPw });
      if (error) throw new Error("Current password is incorrect");
      setStep("new");
    } catch (err: any) {
      toast.error(err?.message ?? "Verification failed");
    } finally { setBusy(false); }
  }

  async function changePw(e: React.FormEvent) {
    e.preventDefault();
    if (newPw.length < 6) { toast.error("New password must be at least 6 characters"); return; }
    if (newPw !== confirm) { toast.error("New passwords do not match"); return; }
    setBusy(true);
    try {
      const { error } = await supabase.auth.updateUser({ password: newPw });
      if (error) throw new Error(error.message);
      toast.success("Password changed. Use it next time you sign in.");
      setOldPw(""); setNewPw(""); setConfirm(""); setStep("current"); setOpen(false);
    } catch (err: any) {
      toast.error(err?.message ?? "Could not change password");
    } finally { setBusy(false); }
  }

  return (
    <Card className="mt-6 p-6">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-xl">Change password</h2>
          <p className="text-sm text-muted-foreground">Update your login password.</p>
        </div>
        <Button onClick={() => { setStep("current"); setOldPw(""); setNewPw(""); setConfirm(""); setOpen(true); }}>
          Change password
        </Button>
      </div>

      <Dialog open={open} onOpenChange={(o) => { setOpen(o); if (!o) { setStep("current"); setOldPw(""); setNewPw(""); setConfirm(""); } }}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{step === "current" ? "Confirm current password" : "Set a new password"}</DialogTitle>
            <DialogDescription>
              {step === "current" ? "Enter your current password to continue." : "Choose a new password and confirm it."}
            </DialogDescription>
          </DialogHeader>
          {step === "current" ? (
            <form className="grid gap-3" onSubmit={verifyCurrent}>
              <div>
                <Label>Current password</Label>
                <PasswordInput value={oldPw} onChange={(e) => setOldPw(e.target.value)} autoComplete="current-password" autoFocus />
              </div>
              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
                <Button type="submit" disabled={busy || !oldPw}>{busy ? "Checking…" : "Continue"}</Button>
              </DialogFooter>
            </form>
          ) : (
            <form className="grid gap-3" onSubmit={changePw}>
              <div>
                <Label>New password</Label>
                <PasswordInput value={newPw} onChange={(e) => setNewPw(e.target.value)} autoComplete="new-password" autoFocus />
              </div>
              <div>
                <Label>Confirm new password</Label>
                <PasswordInput value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="new-password" />
              </div>
              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setStep("current")}>Back</Button>
                <Button type="submit" disabled={busy}>{busy ? "Updating…" : "Update password"}</Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </Card>
  );
}

function TwoFactorPinCard() {
  const setPin = useServerFn(setMyPin);
  const disablePin = useServerFn(disableMyPin);
  const getStatus = useServerFn(getMyPinStatus);
  const qc = useQueryClient();
  const { data: status } = useQuery({ queryKey: ["pin-status"], queryFn: () => getStatus() });
  const enabled = !!status?.enabled;

  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<"set" | "disable">("set");
  const [pin, setPin1] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!/^\d{4}$/.test(pin)) { toast.error("PIN must be 4 digits"); return; }
    setBusy(true);
    try {
      if (mode === "set") {
        if (pin !== confirm) { toast.error("PINs do not match"); setBusy(false); return; }
        await setPin({ data: { pin, enabled: true } });
        toast.success("PIN saved. You'll enter it after every login.");
      } else {
        await disablePin({ data: { pin } });
        toast.success("PIN disabled");
      }
      setOpen(false); setPin1(""); setConfirm("");
      qc.invalidateQueries({ queryKey: ["pin-status"] });
    } catch (e: any) { toast.error(e?.message ?? "Failed"); }
    finally { setBusy(false); }
  }

  return (
    <Card className="mt-6 p-6">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-xl">Two-factor PIN</h2>
          <p className="text-sm text-muted-foreground">
            {enabled
              ? "A 4-digit PIN is required after every login."
              : "Add a 4-digit PIN that will be asked after every login."}
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant={enabled ? "outline" : "default"} onClick={() => { setMode("set"); setPin1(""); setConfirm(""); setOpen(true); }}>
            {enabled ? "Change PIN" : "Set PIN"}
          </Button>
          {enabled && (
            <Button variant="destructive" onClick={() => { setMode("disable"); setPin1(""); setConfirm(""); setOpen(true); }}>
              Disable
            </Button>
          )}
        </div>
      </div>

      <Dialog open={open} onOpenChange={(o) => { setOpen(o); if (!o) { setPin1(""); setConfirm(""); } }}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>{mode === "set" ? (enabled ? "Change PIN" : "Set PIN") : "Disable PIN"}</DialogTitle>
            <DialogDescription>
              {mode === "set" ? "Choose a 4-digit code. You will enter it after every sign-in." : "Enter your current PIN to disable."}
            </DialogDescription>
          </DialogHeader>
          <form className="grid gap-3" onSubmit={submit}>
            <div>
              <Label>{mode === "set" ? "New PIN" : "Current PIN"}</Label>
              <Input
                value={pin}
                onChange={(e) => setPin1(e.target.value.replace(/\D/g, "").slice(0, 4))}
                inputMode="numeric" maxLength={4} autoFocus
                className="text-center text-xl tracking-[0.6em]"
              />
            </div>
            {mode === "set" && (
              <div>
                <Label>Confirm PIN</Label>
                <Input
                  value={confirm}
                  onChange={(e) => setConfirm(e.target.value.replace(/\D/g, "").slice(0, 4))}
                  inputMode="numeric" maxLength={4}
                  className="text-center text-xl tracking-[0.6em]"
                />
              </div>
            )}
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
              <Button type="submit" disabled={busy || pin.length !== 4}>
                {busy ? "Saving…" : mode === "set" ? "Save PIN" : "Disable PIN"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </Card>
  );
}

function LanguageCard({ current, save, qc }: { current: string; save: any; qc: any }) {
  const [value, setValue] = useState(current);
  useEffect(() => { setValue(current); }, [current]);
  const [busy, setBusy] = useState(false);

  async function apply() {
    setBusy(true);
    try {
      await save({ data: { language: value } });
      qc.invalidateQueries({ queryKey: ["profile"] });
      toast.success("Language updated");
    } catch (e: any) { toast.error(e?.message ?? "Could not save"); }
    finally { setBusy(false); }
  }

  return (
    <Card className="mt-6 p-6">
      <h2 className="font-display text-xl">App language</h2>
      <p className="text-sm text-muted-foreground">Choose a language and every word in the app will translate automatically.</p>
      <div className="mt-4 grid gap-3 md:max-w-md">
        <SearchableSelect
          value={value}
          onChange={setValue}
          options={TRANSLATE_LANGUAGES.map(l => ({ value: l.name, label: l.name, keywords: l.code }))}
          placeholder="Select language"
          searchPlaceholder="Search language"
        />
        <div className="flex justify-end">
          <Button onClick={apply} disabled={busy || value === current}>{busy ? "Applying…" : "Apply language"}</Button>
        </div>
      </div>
    </Card>
  );
}

function PersonalizationCard({ current, save, qc }: { current: string; save: any; qc: any }) {
  const [busy, setBusy] = useState(false);
  async function pick(theme: "light" | "dark") {
    if (theme === current) return;
    setBusy(true);
    try {
      await save({ data: { theme } });
      qc.invalidateQueries({ queryKey: ["profile"] });
      toast.success(`${theme === "dark" ? "Dark" : "Light"} mode on`);
    } catch (e: any) { toast.error(e?.message ?? "Could not save"); }
    finally { setBusy(false); }
  }
  return (
    <Card className="mt-6 p-6">
      <h2 className="font-display text-xl">Personalization</h2>
      <p className="text-sm text-muted-foreground">Pick your appearance.</p>
      <div className="mt-4 grid grid-cols-2 gap-3 md:max-w-md">
        <button type="button" disabled={busy} onClick={() => pick("light")}
          className={cn("flex items-center gap-3 rounded-lg border-2 p-4 text-left transition",
            current === "light" ? "border-primary bg-accent" : "border-border hover:bg-muted")}>
          <Sun className="h-5 w-5" />
          <div>
            <div className="font-semibold">Light</div>
            <div className="text-xs text-muted-foreground">Default bright theme</div>
          </div>
        </button>
        <button type="button" disabled={busy} onClick={() => pick("dark")}
          className={cn("flex items-center gap-3 rounded-lg border-2 p-4 text-left transition",
            current === "dark" ? "border-primary bg-accent" : "border-border hover:bg-muted")}>
          <Moon className="h-5 w-5" />
          <div>
            <div className="font-semibold">Dark</div>
            <div className="text-xs text-muted-foreground">Neutral dark, logo stays red</div>
          </div>
        </button>
      </div>
    </Card>
  );
}

function ReportBugCard({ submit }: { submit: any }) {
  const [open, setOpen] = useState(false);
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  async function send(e: React.FormEvent) {
    e.preventDefault();
    if (body.trim().length < 10) { toast.error("Please describe the issue (at least 10 characters)"); return; }
    setBusy(true);
    try {
      await submit({ data: { subject: "Bug report", body: body.trim() } });
      toast.success("Thanks, our team will look into it");
      setBody(""); setOpen(false);
    } catch (e: any) { toast.error(e?.message ?? "Could not send"); }
    finally { setBusy(false); }
  }
  return (
    <Card className="mt-6 p-6">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-xl">Report a bug</h2>
          <p className="text-sm text-muted-foreground">Tell us about any issue you encountered.</p>
        </div>
        <Button variant="outline" onClick={() => setOpen(true)}>Report a bug</Button>
      </div>

      <Dialog open={open} onOpenChange={(o) => { setOpen(o); if (!o) setBody(""); }}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Report a bug</DialogTitle>
            <DialogDescription>Describe what happened and what you expected.</DialogDescription>
          </DialogHeader>
          <form className="grid gap-3" onSubmit={send}>
            <Textarea
              rows={6}
              autoFocus
              placeholder="What happened and what you expected."
              value={body}
              onChange={(e) => setBody(e.target.value)}
            />
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
              <Button type="submit" disabled={busy}>{busy ? "Sending…" : "Submit"}</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </Card>
  );
}

function WalletCreditRedeemCard() {
  const qc = useQueryClient();
  const redeem = useServerFn(redeemMyWalletCreditCode);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  async function apply() {
    if (!code.trim()) return;
    setBusy(true);
    try {
      const res = await redeem({ data: { code: code.trim() } });
      toast.success(`Credited $${res.amount.toFixed(2)} to your wallet`);
      setCode("");
      qc.invalidateQueries({ queryKey: ["profile"] });
      qc.invalidateQueries({ queryKey: ["wallet-transactions"] });
    } catch (e: any) {
      toast.error(e?.message ?? "Could not redeem code");
    } finally { setBusy(false); }
  }
  return (
    <Card className="mt-6 p-6">
      <h3 className="font-display text-lg">Wallet credit code</h3>
      <p className="text-sm text-muted-foreground mb-3">Have a code? Paste it here to credit your wallet.</p>
      <div className="flex gap-2">
        <Input value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="Enter code" className="font-mono" />
        <Button onClick={apply} disabled={busy || !code.trim()}>Apply</Button>
      </div>
    </Card>
  );
}

type ChangeField = "email" | "phone" | "country";

function ChangeLink({
  field, label, current, countryOptions, dialOptions,
}: {
  field: ChangeField;
  label: string;
  current: string;
  countryOptions: { value: string; label: string; keywords?: string }[];
  dialOptions: { value: string; label: string; keywords?: string }[];
}) {
  const qc = useQueryClient();
  const sendCode = useServerFn(sendContactChangeCode);
  const change = useServerFn(changeMyContactDetail);
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState<"start" | "verify">("start");
  const [busy, setBusy] = useState(false);
  const [code, setCode] = useState("");
  const [value, setValue] = useState("");
  const [dial, setDial] = useState("");

  function reset() {
    setStep("start"); setCode(""); setValue(""); setDial(""); setBusy(false);
  }

  async function requestCode() {
    setBusy(true);
    try {
      const res: any = await sendCode();
      toast.success(`We sent a code to ${res?.email ?? "your registered email"}`);
      setStep("verify");
    } catch (e: any) { toast.error(e?.message ?? "Could not send the code"); }
    finally { setBusy(false); }
  }

  async function submit() {
    const finalValue = field === "phone" ? `${dial.split("|")[0]} ${value}`.trim() : value.trim();
    if (!code.trim()) { toast.error("Enter the code sent to your email"); return; }
    if (!finalValue) { toast.error(`Enter your new ${label.toLowerCase()}`); return; }
    setBusy(true);
    try {
      await change({ data: { field, value: finalValue, code: code.trim() } });
      toast.success(`${label} updated`);
      qc.invalidateQueries({ queryKey: ["profile"] });
      setOpen(false);
      reset();
    } catch (e: any) { toast.error(e?.message ?? "Could not change this detail"); }
    finally { setBusy(false); }
  }

  return (
    <>
      <button
        type="button"
        onClick={() => { setOpen(true); reset(); }}
        className="mt-1 text-sm font-medium text-red-600 hover:underline"
      >
        Change
      </button>
      <Dialog open={open} onOpenChange={(o) => { setOpen(o); if (!o) reset(); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Change {label.toLowerCase()}</DialogTitle>
            <DialogDescription>
              For your security we send a verification code to your registered email first.
            </DialogDescription>
          </DialogHeader>

          {step === "start" ? (
            <div className="space-y-3 text-sm">
              <p className="text-muted-foreground break-words">Current {label.toLowerCase()}: {current || "Not set"}</p>
              <Button onClick={requestCode} disabled={busy}>{busy ? "Sending…" : "Get code"}</Button>
            </div>
          ) : (
            <div className="grid gap-4">
              <div>
                <Label>Verification code</Label>
                <Input inputMode="numeric" value={code} onChange={(e) => setCode(e.target.value)} placeholder="6 digit code" />
              </div>
              <div>
                <Label>New {label.toLowerCase()}</Label>
                {field === "country" ? (
                  <SearchableSelect
                    value={value}
                    onChange={setValue}
                    options={countryOptions}
                    placeholder="Select country"
                    searchPlaceholder="Search country"
                  />
                ) : field === "phone" ? (
                  <div className="grid grid-cols-[130px_1fr] gap-2">
                    <SearchableSelect
                      value={dial}
                      onChange={setDial}
                      options={dialOptions}
                      placeholder="Code"
                      searchPlaceholder="Search code"
                    />
                    <Input inputMode="tel" value={value} onChange={(e) => setValue(e.target.value)} placeholder="555 000 1234" />
                  </div>
                ) : (
                  <Input type="email" value={value} onChange={(e) => setValue(e.target.value)} placeholder="you@example.com" />
                )}
              </div>
              <DialogFooter>
                <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
                <Button onClick={submit} disabled={busy}>{busy ? "Saving…" : "Confirm change"}</Button>
              </DialogFooter>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}

function DropReviewCard() {
  const [open, setOpen] = useState(false);
  const [rating, setRating] = useState(5);
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const send = useServerFn(submitMyReview);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (body.trim().length < 10) { toast.error("Please write at least 10 characters"); return; }
    setBusy(true);
    try {
      await send({ data: { rating, body: body.trim() } });
      toast.success("Thanks for your review");
      setBody(""); setRating(5); setOpen(false);
    } catch (e: any) { toast.error(e?.message ?? "Could not send your review"); }
    finally { setBusy(false); }
  }

  return (
    <Card className="mt-6 p-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h3 className="font-display text-lg">Drop a review</h3>
          <p className="mt-1 text-sm text-muted-foreground">Tell us what you think about Submit Tasks.</p>
        </div>
        <Button className="bg-red-600 text-white hover:bg-red-700" onClick={() => setOpen(true)}>Submit</Button>
      </div>

      <Dialog open={open} onOpenChange={(o) => { setOpen(o); if (!o) { setBody(""); setRating(5); } }}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Drop a review</DialogTitle>
            <DialogDescription>Choose a star rating, then tell us about your experience.</DialogDescription>
          </DialogHeader>
          <form className="grid gap-3" onSubmit={submit}>
            <div className="flex items-center gap-1">
              {[1, 2, 3, 4, 5].map((n) => (
                <button
                  key={n}
                  type="button"
                  aria-label={`${n} star${n > 1 ? "s" : ""}`}
                  onClick={() => setRating(n)}
                  className="p-0.5"
                >
                  <Star className={"h-7 w-7 " + (n <= rating ? "fill-red-600 text-red-600" : "text-muted-foreground/40")} />
                </button>
              ))}
              <span className="ml-2 text-sm text-muted-foreground">{rating}/5</span>
            </div>
            <Textarea
              rows={6}
              autoFocus
              placeholder="What did you like, and what can we do better?"
              value={body}
              onChange={(e) => setBody(e.target.value)}
            />
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
              <Button type="submit" disabled={busy} className="bg-red-600 text-white hover:bg-red-700">{busy ? "Sending…" : "Submit"}</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </Card>
  );
}

