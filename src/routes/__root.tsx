import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  HeadContent,
  Scripts,
} from "@tanstack/react-router";
import { lazy, Suspense, useEffect, type ReactNode } from "react";

import appCss from "../styles.css?url";
import { reportLovableError } from "../lib/lovable-error-reporting";
import { AuthProvider } from "@/lib/auth-context";
import { UiModeProvider, useUiMode } from "@/lib/ui-mode";
import { SiteHeader } from "@/components/SiteHeader";
import { UiModePicker } from "@/components/UiModePicker";
import { Toaster } from "@/components/ui/sonner";

const LazyAstralAtmosphere = lazy(() => import("@/components/AstralAtmosphere"));

function AstralLayer() {
  const { mode } = useUiMode();
  if (mode !== "astral") return null;
  return (
    <Suspense fallback={null}>
      <LazyAstralAtmosphere />
    </Suspense>
  );
}

function NotFoundComponent() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-7xl font-bold text-foreground">404</h1>
        <h2 className="mt-4 text-xl font-semibold text-foreground">Page not found</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          The page you're looking for doesn't exist or has been moved.
        </p>
        <div className="mt-6">
          <Link
            to="/"
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Go home
          </Link>
        </div>
      </div>
    </div>
  );
}

function ErrorComponent({ error, reset }: { error: unknown; reset: () => void }) {
  console.error(error);
  const router = useRouter();
  useEffect(() => {
    reportLovableError(error, { boundary: "tanstack_root_error_component" });
  }, [error]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">
          This page didn't load
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Something went wrong on our end. You can try refreshing or head back home.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button
            onClick={() => {
              router.invalidate();
              reset();
            }}
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Try again
          </button>
          <a
            href="/"
            className="inline-flex items-center justify-center rounded-md border border-input bg-background px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-accent"
          >
            Go home
          </a>
        </div>
      </div>
    </div>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: "The Boy Who Saw The Truth — Read the Novel" },
      {
        name: "description",
        content:
          "dark fantasy webnovel, psychological trauma, geopolitical thriller, mythology meets cyberpunk, action novel, reader community interaction enabled",
      },
      { property: "og:title", content: "The Boy Who Saw The Truth — Read the Novel" },
      {
        property: "og:description",
        content:
          "dark fantasy webnovel, psychological trauma, geopolitical thriller, mythology meets cyberpunk, action novel, reader community interaction enabled",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "twitter:site", content: "@Lovable" },
      { name: "twitter:title", content: "The Boy Who Saw The Truth — Read the Novel" },
      {
        name: "twitter:description",
        content:
          "dark fantasy webnovel, psychological trauma, geopolitical thriller, mythology meets cyberpunk, action novel, reader community interaction enabled",
      },
      {
        property: "og:image",
        content:
          "https://storage.googleapis.com/gpt-engineer-file-uploads/attachments/og-images/bb880745-5c55-4687-a78e-0c8b838fc11f",
      },
      {
        name: "twitter:image",
        content:
          "https://storage.googleapis.com/gpt-engineer-file-uploads/attachments/og-images/bb880745-5c55-4687-a78e-0c8b838fc11f",
      },
      { name: "google-site-verification", content: "GavuwTEKvbnnGe4TD91DRRWXCy-nGN1UvAsnsAVFCJQ" },
    ],
    links: [
      {
        rel: "stylesheet",
        href: appCss,
      },
      { rel: "preconnect", href: "https://fonts.googleapis.com" },
      { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
      {
        rel: "stylesheet",
        href: "https://fonts.googleapis.com/css2?family=Cinzel:wght@500;600;700&family=Cormorant+Garamond:ital,wght@0,400;0,500;0,600;1,400&family=Inter:wght@400;500;600&display=swap",
      },
    ],
    scripts: [
      {
        type: "application/ld+json",
        children: JSON.stringify({
          "@context": "https://schema.org",
          "@type": "WebSite",
          name: "The Boy Who Saw The Truth",
          url: "https://the-truth-chronicles-reader.lovable.app",
        }),
      },
      {
        type: "application/ld+json",
        children: JSON.stringify({
          "@context": "https://schema.org",
          "@type": "Organization",
          name: "The Boy Who Saw The Truth",
          url: "https://the-truth-chronicles-reader.lovable.app",
        }),
      },
      {
        children: `try{var m=localStorage.getItem("ttc_ui_mode");document.documentElement.dataset.uiMode=(m==="astral"||m==="swift")?m:"swift";}catch(e){document.documentElement.dataset.uiMode="swift";}`,
      },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <head>
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();

  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <UiModeProvider>
          <AstralLayer />
          <div className="min-h-screen flex flex-col">
            <SiteHeader />
            <main className="flex-1">
              <Outlet />
            </main>
            <footer className="border-t border-border/40 py-8 text-center text-sm text-muted-foreground">
              <p className="font-display tracking-widest text-xs uppercase">
                The Boy Who Saw The Truth
              </p>
              <p className="mt-2">Tread softly — the veil is thin.</p>
              <p className="mt-2 text-xs text-muted-foreground/80">
                © 2026–2027 Devansh Sharma. All rights reserved.
              </p>
            </footer>
          </div>
          <UiModePicker />
          <Toaster />
        </UiModeProvider>
      </AuthProvider>
    </QueryClientProvider>
  );
}
