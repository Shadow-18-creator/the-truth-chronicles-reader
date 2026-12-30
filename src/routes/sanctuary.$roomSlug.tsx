import { createFileRoute, Outlet, Link, useParams } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { lazy, Suspense, useEffect, useState } from "react";
import { fetchRoomBySlug, type Room } from "@/lib/rooms";
import { getSanctuaryTheme } from "@/lib/room-setup.functions";
import {
  isValidSanctuaryThemeId,
  normalizeSanctuaryThemeId,
  type SanctuaryThemeId,
} from "@/lib/sanctuary-themes";
import { loadReaderPreferences, type ReaderPreferences } from "@/lib/reader-experience";
import { useUiMode } from "@/lib/ui-mode";
import { runPerformanceTunerAgent } from "@/lib/ui-swarm";

const LazySanctuaryAstralAtmosphere = lazy(() =>
  import("@/components/SanctuaryAstralAtmosphere").then((m) => ({
    default: m.SanctuaryAstralAtmosphere,
  })),
);
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  BookOpen,
  Eye,
  ShieldCheck,
  Settings,
  ArrowLeft,
  Moon,
  MessageSquare,
  Users,
  Compass,
} from "lucide-react";

export const Route = createFileRoute("/sanctuary/$roomSlug")({
  component: SanctuaryLayout,
});

function SanctuaryLayout() {
  const { roomSlug } = useParams({ from: "/sanctuary/$roomSlug" });
  const getThemeFn = useServerFn(getSanctuaryTheme);
  const { mode } = useUiMode();
  const [previewThemeId, setPreviewThemeId] = useState<SanctuaryThemeId | null>(null);
  const [readerPrefs, setReaderPrefs] = useState<ReaderPreferences>(() => loadReaderPreferences());
  const [autoPauseAurora, setAutoPauseAurora] = useState(false);

  useEffect(() => {
    const prefersReducedMotion =
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const deviceMemoryGb =
      typeof navigator !== "undefined"
        ? (navigator as Navigator & { deviceMemory?: number }).deviceMemory
        : undefined;
    const decision = runPerformanceTunerAgent({ prefersReducedMotion, deviceMemoryGb });
    setAutoPauseAurora(decision.pauseAurora);
  }, []);

  useEffect(() => {
    const onPreview = (event: Event) => {
      const detail = (event as CustomEvent<string>).detail;
      if (isValidSanctuaryThemeId(detail)) {
        setPreviewThemeId(detail);
      }
    };
    const onPrefs = (event: Event) => {
      const detail = (event as CustomEvent<ReaderPreferences>).detail;
      if (detail) setReaderPrefs(detail);
    };
    window.addEventListener("sanctuary:theme-preview", onPreview);
    window.addEventListener("sanctuary:reader-prefs", onPrefs);
    return () => {
      window.removeEventListener("sanctuary:theme-preview", onPreview);
      window.removeEventListener("sanctuary:reader-prefs", onPrefs);
    };
  }, []);

  useEffect(() => {
    setPreviewThemeId(null);
  }, [roomSlug]);

  const {
    data: room,
    isLoading,
    isError,
    error,
    refetch,
  } = useQuery({
    queryKey: ["sanctuary-room", roomSlug],
    queryFn: () => fetchRoomBySlug(roomSlug),
  });

  const { data: savedTheme } = useQuery({
    queryKey: ["sanctuary-theme", roomSlug],
    queryFn: () => getThemeFn({ data: { roomSlug } }),
    enabled: Boolean(room),
    staleTime: 30_000,
  });

  if (isLoading) {
    return (
      <div className="container mx-auto px-4 py-24 text-center text-muted-foreground">
        Entering the Sanctuary…
      </div>
    );
  }

  if (isError) {
    return (
      <div className="container mx-auto max-w-md px-4 py-24 text-center">
        <h1 className="font-display text-2xl font-bold">Sanctuary unavailable</h1>
        <p role="alert" className="mt-2 text-sm text-muted-foreground">
          {error instanceof Error ? error.message : "Could not load this sanctuary."}
        </p>
        <Button className="mt-6" variant="outline" onClick={() => void refetch()}>
          Try again
        </Button>
      </div>
    );
  }

  if (!room) {
    return (
      <div className="container mx-auto px-4 py-24 text-center max-w-md">
        <h1 className="font-display text-2xl font-bold">Sanctuary Not Found</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          The author chamber you seek does not exist in the Truth Chronicles archives.
        </p>
        <Button asChild className="mt-6" variant="outline">
          <Link to="/">Return to Truth Chronicles Reader App</Link>
        </Button>
      </div>
    );
  }

  const themeId = previewThemeId ?? normalizeSanctuaryThemeId(savedTheme?.themeId ?? room.theme_id);
  const isAstral = mode === "astral" && !readerPrefs.batterySaver && !autoPauseAurora;

  return (
    <div
      data-sanctuary-theme={themeId}
      data-sanctuary-astral={isAstral ? "on" : "off"}
      className="relative isolate min-h-screen bg-background text-foreground"
    >
      {isAstral && (
        <Suspense fallback={null}>
          <LazySanctuaryAstralAtmosphere
            themeId={themeId}
            showParticles={readerPrefs.ambientParticles}
          />
        </Suspense>
      )}
      <div className="relative z-10">
        {/* Sanctuary Sub-Header & Navigation */}
        <div className="sticky top-16 z-30 border-b border-border/50 backdrop-blur-md bg-card/60">
          <div className="container mx-auto px-3 sm:px-4 py-2.5 sm:py-3 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-2.5 lg:gap-3">
            <div className="flex items-center gap-2 sm:gap-3 min-w-0">
              <Link
                to="/"
                className="text-xs text-muted-foreground hover:text-foreground flex items-center gap-1.5 px-2.5 py-1.5 rounded bg-muted/40 hover:bg-muted transition-colors shrink-0 whitespace-nowrap"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Truth Chronicles Hub</span>
                <span className="sm:hidden">Hub</span>
              </Link>

              <span className="text-border shrink-0">|</span>

              <div className="flex items-center gap-2 min-w-0">
                <span className="font-display font-bold text-sm md:text-base text-glow truncate">
                  {room.title}
                </span>
                <Badge
                  variant="outline"
                  className="text-[10px] py-0 px-2 border-primary/40 text-primary hidden sm:inline-flex shrink-0"
                >
                  {room.genre || "Sanctuary"}
                </Badge>
                <span className="text-xs text-muted-foreground hidden md:inline whitespace-nowrap">
                  by <strong className="text-foreground">{room.author_name}</strong>
                </span>
              </div>
            </div>

            <nav
              aria-label="Sanctuary navigation"
              className="flex items-center gap-1 overflow-x-auto pb-0.5 lg:pb-0 -mx-1 px-1 text-xs font-sans w-full lg:w-auto"
            >
              <Link
                to="/sanctuary/$roomSlug"
                params={{ roomSlug }}
                activeProps={{ className: "text-primary bg-primary/10 font-medium" }}
                className="px-3 py-1.5 rounded-md text-muted-foreground hover:text-foreground transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <Moon className="h-3.5 w-3.5" /> Overview
              </Link>

              <Link
                to="/sanctuary/$roomSlug/chapters"
                params={{ roomSlug }}
                activeProps={{ className: "text-primary bg-primary/10 font-medium" }}
                className="px-3 py-1.5 rounded-md text-muted-foreground hover:text-foreground transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <BookOpen className="h-3.5 w-3.5" /> Chapters
              </Link>

              <Link
                to="/sanctuary/$roomSlug/keeper"
                params={{ roomSlug }}
                activeProps={{ className: "text-primary bg-primary/10 font-medium" }}
                className="px-3 py-1.5 rounded-md text-muted-foreground hover:text-foreground transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <Eye className="h-3.5 w-3.5" /> The Keeper
              </Link>

              <Link
                to="/sanctuary/$roomSlug/halls"
                params={{ roomSlug }}
                activeProps={{ className: "text-primary bg-primary/10 font-medium" }}
                className="px-3 py-1.5 rounded-md text-muted-foreground hover:text-foreground transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <MessageSquare className="h-3.5 w-3.5" /> Author Room
              </Link>

              <Link
                to="/sanctuary/$roomSlug/characters"
                params={{ roomSlug }}
                activeProps={{ className: "text-primary bg-primary/10 font-medium" }}
                className="px-3 py-1.5 rounded-md text-muted-foreground hover:text-foreground transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <Users className="h-3.5 w-3.5" /> Characters
              </Link>

              <Link
                to="/sanctuary/$roomSlug/lore"
                params={{ roomSlug }}
                activeProps={{ className: "text-primary bg-primary/10 font-medium" }}
                className="px-3 py-1.5 rounded-md text-muted-foreground hover:text-foreground transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <Compass className="h-3.5 w-3.5" /> Lore
              </Link>

              <Link
                to="/sanctuary/$roomSlug/admin"
                params={{ roomSlug }}
                activeProps={{ className: "text-primary bg-primary/10 font-medium" }}
                className="px-3 py-1.5 rounded-md text-muted-foreground hover:text-foreground transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <ShieldCheck className="h-3.5 w-3.5 text-primary" /> Scriptorium
              </Link>

              <Link
                to="/sanctuary/$roomSlug/settings"
                params={{ roomSlug }}
                activeProps={{ className: "text-primary bg-primary/10 font-medium" }}
                className="px-3 py-1.5 rounded-md text-muted-foreground hover:text-foreground transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <Settings className="h-3.5 w-3.5" /> Host Keys
              </Link>
            </nav>
          </div>
        </div>

        {/* Main Sanctuary View */}
        <Outlet />
      </div>
    </div>
  );
}
