import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { z } from "zod";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { lovable } from "@/integrations/lovable";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { COUNTRIES } from "@/lib/countries";

const authSearchSchema = z.object({ mode: z.enum(["login", "signup"]).optional() });

export const Route = createFileRoute("/auth")({
  validateSearch: (s) => authSearchSchema.parse(s),
  head: () => ({
    meta: [
      { title: "Sign in — Submit Tasks" },
      { name: "description", content: "Sign in or create an account to submit tasks and manage your orders." },
    ],
  }),
  component: AuthPage,
});

const signUpSchema = z.object({
  first_name: z.string().trim().min(1, "Required"),
  last_name: z.string().trim().min(1, "Required"),
  email: z.string().trim().email("Invalid email"),
  country: z.string().trim().min(1, "Required"),
  phone: z.string().trim().min(6, "Include country code"),
  password: z.string()
    .min(8, "Minimum 8 characters")
    .regex(/[A-Z]/, "One uppercase letter required")
    .regex(/[a-z]/, "One lowercase letter required")
    .regex(/[0-9]/, "One number required")
    .regex(/[^A-Za-z0-9]/, "One special character required"),
  confirm: z.string(),
}).refine((d) => d.password === d.confirm, { message: "Passwords do not match", path: ["confirm"] });

function AuthPage() {
  const { mode } = Route.useSearch();
  const navigate = useNavigate();
  const [isSignup, setIsSignup] = useState(mode === "signup");
  const [busy, setBusy] = useState(false);
  const [country, setCountry] = useState("");
  const [dial, setDial] = useState("+1");

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      if (data.user) navigate({ to: "/dashboard", replace: true });
    });
  }, [navigate]);

  async function handleGoogle() {
    setBusy(true);
    const res = await lovable.auth.signInWithOAuth("google", { redirect_uri: window.location.origin + "/auth/callback" });
    if (res.error) { toast.error(res.error.message ?? "Google sign-in failed"); setBusy(false); return; }
    if (res.redirected) return;
    navigate({ to: "/dashboard", replace: true });
  }

  async function handleLogin(fd: FormData) {
    setBusy(true);
    const email = String(fd.get("email") ?? "");
    const password = String(fd.get("password") ?? "");
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) { toast.error("Incorrect email or password."); setBusy(false); return; }
    toast.success("Welcome back");
    navigate({ to: "/dashboard", replace: true });
  }

  async function handleSignup(fd: FormData) {
    const phoneNumber = String(fd.get("phone_number") ?? "").trim();
    const parsed = signUpSchema.safeParse({
      first_name: fd.get("first_name"), last_name: fd.get("last_name"),
      email: fd.get("email"), country, phone: phoneNumber ? `${dial} ${phoneNumber}` : "",
      password: fd.get("password"), confirm: fd.get("confirm"),
    });
    if (!parsed.success) { toast.error(parsed.error.issues[0].message); return; }
    setBusy(true);
    const { first_name, last_name, email, country: c, phone, password } = parsed.data;
    const { error } = await supabase.auth.signUp({
      email, password,
      options: { emailRedirectTo: window.location.origin, data: { first_name, last_name, country: c, phone } },
    });
    if (error) { toast.error(error.message); setBusy(false); return; }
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
            <span className="grid h-8 w-8 place-items-center rounded-md bg-primary text-primary-foreground font-semibold">S</span>
            <span className="font-display text-xl">Submit Tasks</span>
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
              <Select value={country} onValueChange={setCountry}>
                <SelectTrigger><SelectValue placeholder="Select country" /></SelectTrigger>
                <SelectContent className="max-h-[50vh]">
                  {COUNTRIES.map(c => <SelectItem key={c.code} value={c.name}>{c.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label htmlFor="phone_number">Phone</Label>
              <div className="grid grid-cols-[130px_1fr] gap-2">
                <Select value={dial} onValueChange={setDial}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent className="max-h-[50vh]">
                    {COUNTRIES.map(c => <SelectItem key={c.code} value={c.dial}>{c.dial} {c.code}</SelectItem>)}
                  </SelectContent>
                </Select>
                <Input id="phone_number" name="phone_number" inputMode="tel" placeholder="555 000 1234" required />
              </div>
            </div>
            <div><Label htmlFor="password">Password</Label><Input id="password" name="password" type="password" required /></div>
            <div><Label htmlFor="confirm">Confirm password</Label><Input id="confirm" name="confirm" type="password" required /></div>
            <Button type="submit" disabled={busy} className="mt-2">Create account</Button>
          </form>
        ) : (
          <form className="grid gap-3" onSubmit={(e) => { e.preventDefault(); handleLogin(new FormData(e.currentTarget)); }}>
            <div><Label htmlFor="email">Email</Label><Input id="email" name="email" type="email" required /></div>
            <div><Label htmlFor="password">Password</Label><Input id="password" name="password" type="password" required /></div>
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
