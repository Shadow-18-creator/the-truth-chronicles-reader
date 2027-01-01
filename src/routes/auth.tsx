import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import {
  isFirebaseConfigured,
  sendFirebasePasswordReset,
  signInWithFirebaseEmail,
  signInWithFirebaseGoogle,
  signUpWithFirebaseEmail,
} from "@/integrations/firebase/client";
import { getErrorMessage } from "@/lib/errors";
import { Button } from "@/components/ui/button";
import { validatePassword } from "@/lib/password-policy";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { KeyRound, Moon } from "lucide-react";

type AuthMode = "signin" | "signup" | "reset" | "update-password";

export const Route = createFileRoute("/auth")({
  validateSearch: (s: { next?: unknown; mode?: unknown }): { next?: string; mode?: AuthMode } => ({
    next: typeof s.next === "string" ? s.next : undefined,
    mode:
      s.mode === "signin" ||
      s.mode === "signup" ||
      s.mode === "reset" ||
      s.mode === "update-password"
        ? s.mode
        : undefined,
  }),
  head: () => ({
    meta: [
      { title: "Enter — The Boy Who Saw The Truth" },
      {
        name: "description",
        content:
          "Sign in, reset your password, or create an account to bookmark chapters and join the reader halls.",
      },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: AuthPage,
});

function AuthPage() {
  const navigate = useNavigate();
  const { next, mode: initialMode } = Route.useSearch();
  const safeNext = next && next.startsWith("/") && !next.startsWith("//") ? next : null;
  const goNext = () => {
    if (safeNext) navigate({ to: safeNext });
    else navigate({ to: "/" });
  };

  const [mode, setMode] = useState<AuthMode>(initialMode ?? "signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const firebaseReady = isFirebaseConfigured();

  useEffect(() => {
    const { data: sub } = supabase.auth.onAuthStateChange((event) => {
      if (event === "PASSWORD_RECOVERY") {
        setMode("update-password");
      }
    });
    return () => sub.subscription.unsubscribe();
  }, []);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      if (mode === "reset") {
        const redirectTo = `${window.location.origin}/auth?mode=update-password`;
        const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo });
        if (firebaseReady) {
          await sendFirebasePasswordReset(email).catch(() => undefined);
        }
        if (error) toast.error(error.message);
        else {
          toast.success("Password reset link sent! Check your email inbox.");
          setMode("signin");
        }
        return;
      }

      if (mode === "update-password") {
        const check = validatePassword(password);
        if (!check.valid) {
          toast.error(check.message);
          return;
        }
        if (password !== confirmPassword) {
          toast.error("Passwords do not match.");
          return;
        }
        const { error } = await supabase.auth.updateUser({ password });
        if (error) toast.error(error.message);
        else {
          toast.success("Password updated! You are signed in.");
          goNext();
        }
        return;
      }

      if (mode === "signup") {
        const check = validatePassword(password);
        if (!check.valid) {
          toast.error(check.message);
          return;
        }
        const emailRedirectTo = safeNext
          ? `${window.location.origin}${safeNext}`
          : window.location.origin;
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: { emailRedirectTo },
        });
        if (firebaseReady) {
          await signUpWithFirebaseEmail(email, password).catch(() => undefined);
        }
        if (error) toast.error(error.message);
        else if (data.session) {
          toast.success("Welcome to The Boy Who Saw The Truth.");
          goNext();
        } else {
          toast.success("Check your email to confirm your account, then return to continue.");
        }
        return;
      }

      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (firebaseReady) {
        await signInWithFirebaseEmail(email, password).catch(() => undefined);
      }
      if (error) toast.error(error.message);
      else {
        toast.success("Welcome back.");
        goNext();
      }
    } finally {
      setLoading(false);
    }
  };

  const handleFirebaseGoogle = async () => {
    if (!firebaseReady) {
      toast.error("Configure VITE_FIREBASE_* keys in .env to enable Google sign-in.");
      return;
    }
    setLoading(true);
    try {
      const cred = await signInWithFirebaseGoogle();
      const idToken = await cred.user.getIdToken();
      const exRes = await fetch("/api/auth/firebase-exchange", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ idToken }),
      });
      const exData = (await exRes.json()) as {
        bridged?: boolean;
        tokenHash?: string;
        email?: string;
      };
      if (exData.bridged && exData.tokenHash) {
        const { error: otpErr } = await supabase.auth.verifyOtp({
          token_hash: exData.tokenHash,
          type: "magiclink",
        });
        if (otpErr) throw otpErr;
      }
      toast.success(`Signed in with Firebase as ${cred.user.email || cred.user.displayName}.`);
      goNext();
    } catch (err) {
      toast.error(getErrorMessage(err, "Firebase Google sign-in failed."));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="container mx-auto px-4 py-20 max-w-md">
      <div className="rounded-xl border border-border/40 bg-card/60 backdrop-blur p-8 shadow-arcane">
        <div className="text-center mb-8">
          {mode === "reset" || mode === "update-password" ? (
            <KeyRound className="h-8 w-8 text-primary mx-auto mb-3 glow-gold" />
          ) : (
            <Moon className="h-8 w-8 text-primary mx-auto mb-3 glow-gold" />
          )}
          <h1 className="font-display text-3xl text-glow">
            {mode === "signin"
              ? "Return to the veil"
              : mode === "signup"
                ? "Cross the threshold"
                : mode === "reset"
                  ? "Reset your password"
                  : "Choose a new password"}
          </h1>
          <p className="text-muted-foreground text-sm mt-2 font-body italic">
            {mode === "signin"
              ? safeNext === "/profile"
                ? "Sign in to open your profile and create a portrait."
                : "Sign in to continue your reading."
              : mode === "signup"
                ? "Create an account to bookmark, gather, and shape your portrait."
                : mode === "reset"
                  ? "Enter your email to receive a password reset link."
                  : "Enter and confirm your new password below."}
          </p>
        </div>

        <form onSubmit={submit} className="space-y-4">
          {mode !== "update-password" && (
            <div>
              <Label
                htmlFor="auth-email"
                className="font-sans text-xs uppercase tracking-widest text-muted-foreground"
              >
                Email
              </Label>
              <Input
                id="auth-email"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="bg-input/40 border-border/60 mt-1"
              />
            </div>
          )}

          {mode !== "reset" && (
            <div>
              <Label
                htmlFor="auth-password"
                className="font-sans text-xs uppercase tracking-widest text-muted-foreground"
              >
                {mode === "update-password" ? "New Password" : "Password"}
              </Label>
              <Input
                id="auth-password"
                type="password"
                autoComplete={mode === "signin" ? "current-password" : "new-password"}
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="bg-input/40 border-border/60 mt-1"
              />
            </div>
          )}

          {mode === "update-password" && (
            <div>
              <Label
                htmlFor="auth-confirm-password"
                className="font-sans text-xs uppercase tracking-widest text-muted-foreground"
              >
                Confirm New Password
              </Label>
              <Input
                id="auth-confirm-password"
                type="password"
                autoComplete="new-password"
                required
                minLength={6}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="bg-input/40 border-border/60 mt-1"
              />
            </div>
          )}

          <Button
            type="submit"
            disabled={loading}
            className="w-full bg-gold-gradient text-gold-foreground font-sans glow-gold"
          >
            {loading
              ? "…"
              : mode === "signin"
                ? "Enter"
                : mode === "signup"
                  ? "Create account"
                  : mode === "reset"
                    ? "Send reset link"
                    : "Update password"}
          </Button>
        </form>

        {(mode === "signin" || mode === "signup") && (
          <div className="mt-4 space-y-2">
            <div className="relative flex py-2 items-center">
              <div className="flex-grow border-t border-border/40" />
              <span className="flex-shrink mx-3 text-[11px] uppercase tracking-widest text-muted-foreground">
                or
              </span>
              <div className="flex-grow border-t border-border/40" />
            </div>
            <Button
              type="button"
              variant="outline"
              disabled={loading || !firebaseReady}
              onClick={() => void handleFirebaseGoogle()}
              className="w-full text-xs font-sans"
            >
              {firebaseReady
                ? "Continue with Google (Firebase)"
                : "Firebase Google Sign-In (Configure VITE_FIREBASE_* in .env)"}
            </Button>
          </div>
        )}

        <div className="mt-6 space-y-2 text-center">
          {mode === "signin" && (
            <button
              type="button"
              onClick={() => setMode("reset")}
              className="block w-full text-xs text-muted-foreground hover:text-primary font-sans"
            >
              Forgot your password?
            </button>
          )}

          <button
            type="button"
            onClick={() => setMode(mode === "signin" ? "signup" : "signin")}
            className="w-full text-sm text-muted-foreground hover:text-primary font-sans"
          >
            {mode === "signin"
              ? "New here? Create an account"
              : mode === "signup"
                ? "Already a reader? Sign in"
                : "Back to Sign in"}
          </button>
        </div>
      </div>
    </div>
  );
}
