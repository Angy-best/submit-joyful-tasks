import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { lovable } from "@/integrations/lovable";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/PasswordInput";
import { Label } from "@/components/ui/label";
import { COUNTRIES } from "@/lib/countries";
import { SearchableSelect } from "@/components/SearchableSelect";
import { Logo } from "@/components/Logo";
import { Check, X } from "lucide-react";
import { checkLoginAccess, reportCustomerLoginFailure } from "@/lib/login-security.functions";
import { AgreeCheckbox, PolicyLink } from "@/components/PolicyLink";
import { attachReferral } from "@/lib/referrals.functions";
import { ensureWelcomeMessage } from "@/lib/welcome.functions";





const authSearchSchema = z.object({
  mode: z.enum(["login", "signup"]).optional(),
  ref: z.string().max(64).optional(),
});


export const Route = createFileRoute("/auth")({
  validateSearch: (s) => authSearchSchema.parse(s),
  head: () => ({
    meta: [
      { title: "Sign in or create an account · Submit Tasks" },
      { name: "description", content: "Sign in to Submit Tasks or create an account to order expert writing, design, translation and creative work and track every delivery." },
      { property: "og:title", content: "Sign in or create an account · Submit Tasks" },
      { property: "og:description", content: "Access your Submit Tasks workspace to place orders, top up your wallet and follow every delivery." },
      { property: "og:type", content: "website" },
      { property: "og:url", content: "https://submit-joyful-tasks.lovable.app/auth" },
    ],
    links: [{ rel: "canonical", href: "https://submit-joyful-tasks.lovable.app/auth" }],
  }),
  component: AuthPage,
});

type PwChecks = { length: boolean; upper: boolean; lower: boolean; number: boolean; special: boolean };
function checkPw(pw: string): PwChecks {
  return {
    length: pw.length >= 8,
    upper: /[A-Z]/.test(pw),
    lower: /[a-z]/.test(pw),
    number: /[0-9]/.test(pw),
    special: /[^A-Za-z0-9]/.test(pw),
  };
}
const pwAllOk = (c: PwChecks) => c.length && c.upper && c.lower && c.number && c.special;

function AuthPage() {
  const { mode, ref } = Route.useSearch();
  const navigate = useNavigate();
  const [isSignup, setIsSignup] = useState(mode === "signup" || !!ref);
  const attachRef = useServerFn(attachReferral);
  const addWelcome = useServerFn(ensureWelcomeMessage);


  const [busy, setBusy] = useState(false);
  const [country, setCountry] = useState("");
  const [dial, setDial] = useState("");
  const [password, setPassword] = useState("");
  const [pwError, setPwError] = useState("");
  const [confirmError, setConfirmError] = useState("");
  const [agreeTerms, setAgreeTerms] = useState(false);
  const [agreeAge, setAgreeAge] = useState(false);

  const checkAccess = useServerFn(checkLoginAccess);
  const reportFailure = useServerFn(reportCustomerLoginFailure);

  const countryOptions = useMemo(
    () => COUNTRIES.map(c => ({ value: c.name, label: c.name, keywords: `${c.code} ${c.dial}` })),
    [],
  );
  const dialOptions = useMemo(
    () => COUNTRIES.map(c => ({ value: c.dial + "|" + c.code, label: `${c.dial} ${c.code}`, keywords: c.name })),
    [],
  );
  const pwChecks = checkPw(password);

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      if (data.user) navigate({ to: "/dashboard", replace: true });
    });
  }, [navigate]);

  // Country picked, sync dial to that country's dial code automatically.
  function pickCountry(name: string) {
    setCountry(name);
    const c = COUNTRIES.find(c => c.name === name);
    if (c) setDial(c.dial + "|" + c.code);
  }

  async function handleGoogle() {
    setBusy(true);
    const res = await lovable.auth.signInWithOAuth("google", { redirect_uri: window.location.origin + "/auth/callback" });
    if (res.error) { toast.error(res.error.message ?? "Google sign-in failed"); setBusy(false); return; }
    if (res.redirected) return;
    navigate({ to: "/dashboard", replace: true });
  }

  async function handleLogin(fd: FormData) {
    setBusy(true);
    const email = String(fd.get("email") ?? "").trim();
    const pw = String(fd.get("password") ?? "");
    try {
      const access = await checkAccess();
      if (access.blocked) {
        toast.error("Sign-in from this network has been blocked. Please contact support.");
        return;
      }
      const { error } = await supabase.auth.signInWithPassword({ email, password: pw });
      if (error) {
        const unavailable = error.status === 0 || /failed to fetch|network|fetcherror|temporarily unavailable/i.test(`${error.name} ${error.message}`);
        if (unavailable) {
          toast.error("Sign-in is temporarily unavailable. Your password has not been rejected. Please try again shortly.");
          return;
        }
        await reportFailure({ data: { email } }).catch(() => null);
        toast.error("Incorrect email or password.");
        return;
      }
      toast.success("Welcome back");
      navigate({ to: "/dashboard", replace: true });
    } catch (error) {
      const message = error instanceof Error ? error.message : "";
      if (/failed to fetch|network|fetcherror|temporarily unavailable/i.test(message)) {
        toast.error("Sign-in is temporarily unavailable. Your password has not been rejected. Please try again shortly.");
      } else {
        toast.error("Sign-in could not be completed. Please try again.");
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleSignup(fd: FormData) {
    const first_name = String(fd.get("first_name") ?? "").trim();
    const last_name = String(fd.get("last_name") ?? "").trim();
    const email = String(fd.get("email") ?? "").trim();
    const phoneNumber = String(fd.get("phone_number") ?? "").trim();
    const confirm = String(fd.get("confirm") ?? "");

    if (!first_name) return toast.error("First name is required");
    if (!last_name) return toast.error("Last name is required");
    if (!email) return toast.error("Email is required");
    if (!country) return toast.error("Country is required");
    if (!dial) return toast.error("Country code is required");
    if (!phoneNumber) return toast.error("Phone number is required");

    const selectedCountry = COUNTRIES.find(c => c.name === country);
    const dialValue = dial.split("|")[0];
    if (!selectedCountry || selectedCountry.dial !== dialValue) {
      return toast.error("Country code must match the selected country");
    }

    setPwError("");
    setConfirmError("");
    if (!pwAllOk(pwChecks)) {
      const missing = [
        !pwChecks.length && "at least 8 characters",
        !pwChecks.upper && "one uppercase letter",
        !pwChecks.lower && "one lowercase letter",
        !pwChecks.number && "one number",
        !pwChecks.special && "one special character",
      ].filter(Boolean) as string[];
      setPwError(`Your password still needs ${missing.join(", ")}.`);
      return;
    }
    if (password !== confirm) { setConfirmError("Both passwords must match."); return; }
    if (!agreeTerms) return toast.error("Please agree to the Terms & Conditions and Privacy Policy");
    if (!agreeAge) return toast.error("You must confirm that you are above 18 years old");


    setBusy(true);
    const phone = `${dialValue} ${phoneNumber}`;
    const { error } = await supabase.auth.signUp({
      email, password,
      options: { emailRedirectTo: window.location.origin, data: { first_name, last_name, country, phone } },
    });
    if (error) {
      const msg = error.message ?? "Could not create your account";
      if (/password/i.test(msg)) setPwError(msg); else toast.error(msg);
      setBusy(false);
      return;
    }
    // Credit the member whose referral link brought this signup.
    if (ref) { try { await attachRef({ data: { code: ref } }); } catch { /* referral is optional */ } }
    try { await addWelcome(); } catch { /* onboarding message is optional */ }
    toast.success("Welcome! Your account is ready.");


    navigate({ to: "/dashboard", replace: true });
  }

  async function handleForgot() {
    const email = prompt("Enter your account email:");
    if (!email) return;
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: window.location.origin + "/reset-password",
    });
    if (error) toast.error(error.message); else toast.success("If the email exists, a reset link is on the way.");
  }

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <header className="border-b border-border/60">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-4">
          <Link to="/" className="flex items-center gap-2">
            <Logo />
          </Link>
        </div>
      </header>
      <div className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-6 py-12">
        <h1 className="font-display text-4xl">{isSignup ? "Create your account" : "Welcome back"}</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          {isSignup ? "One account for every task you submit." : "Sign in to keep working."}
        </p>

        <div className="mt-6 space-y-3">
          <Button type="button" variant="outline" className="w-full" disabled={busy} onClick={handleGoogle}>
            Continue with Google
          </Button>
          <div className="relative flex items-center py-2 text-xs uppercase text-muted-foreground">
            <div className="flex-grow border-t border-border" />
            <span className="mx-3">or</span>
            <div className="flex-grow border-t border-border" />
          </div>
        </div>

        {isSignup ? (
          <form className="grid gap-3" onSubmit={(e) => { e.preventDefault(); handleSignup(new FormData(e.currentTarget)); }}>
            <div className="grid grid-cols-2 gap-3">
              <div><Label htmlFor="first_name">First name</Label><Input id="first_name" name="first_name" required /></div>
              <div><Label htmlFor="last_name">Last name</Label><Input id="last_name" name="last_name" required /></div>
            </div>
            <div><Label htmlFor="email">Email</Label><Input id="email" name="email" type="email" required /></div>
            <div>
              <Label>Country</Label>
              <SearchableSelect
                value={country}
                onChange={pickCountry}
                options={countryOptions}
                placeholder="Select country"
                searchPlaceholder="Search country"
              />
            </div>
            <div>
              <Label htmlFor="phone_number">Phone</Label>
              <div className="grid grid-cols-[140px_1fr] gap-2">
                <SearchableSelect
                  value={dial}
                  onChange={setDial}
                  options={dialOptions}
                  placeholder="Code"
                  searchPlaceholder="Search code"
                />
                <Input id="phone_number" name="phone_number" inputMode="tel" placeholder="555 000 1234" required />
              </div>
            </div>
            <div>
              <Label htmlFor="password">Password</Label>
              <PasswordInput id="password" name="password" required
                value={password}
                onChange={(e) => { setPassword(e.target.value); setPwError(""); }}
                aria-invalid={Boolean(pwError) || undefined}
              />
              <ul className="mt-2 space-y-1 text-xs">
                <PwRow ok={pwChecks.length} text="At least 8 characters" />
                <PwRow ok={pwChecks.upper} text="At least one uppercase letter" />
                <PwRow ok={pwChecks.lower} text="At least one lowercase letter" />
                <PwRow ok={pwChecks.number} text="At least one number" />
                <PwRow ok={pwChecks.special} text="At least one special character" />
              </ul>
              {pwError && <p className="mt-2 text-xs font-medium text-destructive">{pwError}</p>}
            </div>
            <div>
              <Label htmlFor="confirm">Confirm password</Label>
              <PasswordInput id="confirm" name="confirm" required onChange={() => setConfirmError("")} aria-invalid={Boolean(confirmError) || undefined} />
              {confirmError && <p className="mt-2 text-xs font-medium text-destructive">{confirmError}</p>}
            </div>

            <div className="mt-2 space-y-2">
              <AgreeCheckbox id="agree-terms" checked={agreeTerms} onChange={setAgreeTerms}>
                I have read and agree to the <PolicyLink slug="terms" label="Terms & Conditions" /> and{" "}
                <PolicyLink slug="privacy" label="Privacy Policy" />.
              </AgreeCheckbox>
              <AgreeCheckbox id="agree-age" checked={agreeAge} onChange={setAgreeAge}>
                I am above the age of 18 years old.
              </AgreeCheckbox>
            </div>

            <Button type="submit" disabled={busy || !agreeTerms || !agreeAge} className="mt-2">Create account</Button>

          </form>
        ) : (
          <form className="grid gap-3" onSubmit={(e) => { e.preventDefault(); handleLogin(new FormData(e.currentTarget)); }}>
            <div><Label htmlFor="email">Email</Label><Input id="email" name="email" type="email" required /></div>
            <div><Label htmlFor="password">Password</Label><PasswordInput id="password" name="password" required /></div>
            <div className="flex justify-end">
              <button type="button" onClick={handleForgot} className="text-xs text-muted-foreground hover:text-foreground">
                Forgot password?
              </button>
            </div>
            <Button type="submit" disabled={busy}>Sign in</Button>
          </form>

        )}

        <p className="mt-6 text-center text-sm text-muted-foreground">
          {isSignup ? "Already have an account?" : "New to Submit Tasks?"}{" "}
          <button className="font-medium text-foreground underline" onClick={() => setIsSignup(!isSignup)}>
            {isSignup ? "Sign in" : "Create one"}
          </button>
        </p>
      </div>
    </div>
  );
}

function PwRow({ ok, text }: { ok: boolean; text: string }) {
  return (
    <li className="flex items-center gap-2">
      {ok ? <Check className="h-3.5 w-3.5 text-green-600" /> : <X className="h-3.5 w-3.5 text-red-600" />}
      <span className={ok ? "text-muted-foreground" : "text-red-600"}>{text}</span>
    </li>
  );
}
