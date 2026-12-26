import { Link, useLocation, useNavigate } from "@tanstack/react-router";
import { ShieldCheck } from "lucide-react";
import { useEffect, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/lib/auth-context";

type ProtectedRouteProps = {
  children: ReactNode;
  requireAdmin?: boolean;
  requireSuperAdmin?: boolean;
  redirectTo?: string;
  loadingText?: string;
};

/**
 * Guards client-rendered routes using Supabase Auth state from `useAuth()`.
 * - Unauthenticated users are redirected to `/auth?next=<path>`.
 * - Authenticated users missing the required role see an Access Restricted view.
 */
export function ProtectedRoute({
  children,
  requireAdmin = false,
  requireSuperAdmin = false,
  redirectTo,
  loadingText = "Verifying session…",
}: ProtectedRouteProps) {
  const { user, loading, isAdmin, isSuperAdmin } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const nextPath =
    redirectTo ?? `${location.pathname}${location.searchStr ? location.searchStr : ""}`;

  useEffect(() => {
    if (!loading && !user) {
      void navigate({
        to: "/auth",
        search: { next: nextPath.startsWith("/") ? nextPath : "/" },
        replace: true,
      });
    }
  }, [loading, user, navigate, nextPath]);

  if (loading || !user) {
    return (
      <div className="container mx-auto px-4 py-20 text-center text-muted-foreground">
        {loadingText}
      </div>
    );
  }

  if (requireSuperAdmin && !isSuperAdmin) {
    return (
      <div className="container mx-auto max-w-md px-4 py-20 text-center">
        <ShieldCheck className="mx-auto mb-4 h-12 w-12 text-destructive" />
        <h1 className="font-display text-2xl font-bold">Access Restricted</h1>
        <p className="mt-2 text-muted-foreground">
          Only the platform Super Admin can access this area.
        </p>
        <Button asChild variant="outline" className="mt-6">
          <Link to="/">Return Home</Link>
        </Button>
      </div>
    );
  }

  if (requireAdmin && !isAdmin) {
    return (
      <div className="container mx-auto max-w-md px-4 py-20 text-center">
        <ShieldCheck className="mx-auto mb-4 h-12 w-12 text-destructive" />
        <h1 className="font-display text-2xl font-bold">Author Access Required</h1>
        <p className="mt-2 text-muted-foreground">
          You need author or admin permissions to access this area.
        </p>
        <Button asChild variant="outline" className="mt-6">
          <Link to="/">Return Home</Link>
        </Button>
      </div>
    );
  }

  return <>{children}</>;
}
