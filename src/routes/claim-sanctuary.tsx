import { createFileRoute, useNavigate, useSearch } from "@tanstack/react-router";
import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { ShieldCheck, KeyRound } from "lucide-react";
import { ProtectedRoute } from "@/components/ProtectedRoute";
import { useAuth } from "@/lib/auth-context";
import { claimSanctuaryOwnership } from "@/lib/room-setup.functions";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";

export const Route = createFileRoute("/claim-sanctuary")({
  validateSearch: (search: Record<string, unknown>) => ({
    token: typeof search.token === "string" ? search.token : "",
  }),
  component: () => (
    <ProtectedRoute redirectTo="/claim-sanctuary">
      <ClaimSanctuaryPage />
    </ProtectedRoute>
  ),
});

function ClaimSanctuaryPage() {
  const { token } = useSearch({ from: "/claim-sanctuary" });
  const { user } = useAuth();
  const navigate = useNavigate();
  const claimFn = useServerFn(claimSanctuaryOwnership);
  const [claiming, setClaiming] = useState(false);

  const handleClaim = async () => {
    if (!token || claiming) return;
    setClaiming(true);
    try {
      const result = await claimFn({ data: { token } });
      toast.success(`You are now the owner of "${result.roomTitle}".`);
      await navigate({
        to: "/sanctuary/$roomSlug/settings",
        params: { roomSlug: result.roomSlug },
        replace: true,
      });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not claim sanctuary ownership.");
    } finally {
      setClaiming(false);
    }
  };

  return (
    <div className="container mx-auto max-w-lg px-4 py-20">
      <div className="rounded-xl border border-border/50 bg-card/60 p-8 text-center space-y-5">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full border border-primary/40 bg-primary/10 text-primary">
          <KeyRound className="h-6 w-6" />
        </div>
        <h1 className="font-display text-2xl font-bold text-glow">Claim Sanctuary Ownership</h1>
        <p className="text-sm text-muted-foreground">
          Ownership transfers are encrypted with AES-256-GCM and bound to your{" "}
          <strong className="text-foreground">verified email address</strong>.
        </p>
        {user?.email && (
          <p className="text-xs text-muted-foreground">
            Signed in as <span className="font-mono text-foreground">{user.email}</span>
          </p>
        )}
        {!token ? (
          <p className="text-sm text-destructive">
            Missing claim token. Please open the exact one-time link provided by the Super Admin.
          </p>
        ) : (
          <Button
            onClick={() => void handleClaim()}
            disabled={claiming}
            className="w-full bg-gold-gradient text-gold-foreground font-semibold"
          >
            <ShieldCheck className="h-4 w-4 mr-2" />
            {claiming ? "Verifying & claiming…" : "Verify Email & Claim Ownership"}
          </Button>
        )}
      </div>
    </div>
  );
}
