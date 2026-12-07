import { createFileRoute, Outlet, Link, useParams, useNavigate, useRouterState } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useEffect } from "react";
import { fetchRoomBySlug, fetchRooms } from "@/lib/rooms";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { BookOpen, Eye, ShieldCheck, Settings, ArrowLeft, Moon, Bot, ArrowLeftRight } from "lucide-react";

export const Route = createFileRoute("/sanctuary/$roomSlug")({
  component: SanctuaryLayout,
});

function SanctuaryLayout() {
  const { roomSlug } = useParams({ from: "/sanctuary/$roomSlug" });
  const navigate = useNavigate();
  const pathname = useRouterState({ select: (s) => s.location.pathname });

  useEffect(() => {
    try {
      localStorage.setItem("ttc_active_sanctuary", roomSlug);
    } catch {
      // ignore storage errors
    }
  }, [roomSlug]);

  const { data: room, isLoading } = useQuery({
    queryKey: ["sanctuary-room", roomSlug],
    queryFn: () => fetchRoomBySlug(roomSlug),
  });

  const { data: allRooms = [] } = useQuery({
    queryKey: ["all-sanctuaries"],
    queryFn: () => fetchRooms(),
  });

  const handleSwitchSanctuary = (nextSlug: string) => {
    if (!nextSlug || nextSlug === roomSlug) return;
    if (pathname.includes("/keeper")) {
      navigate({ to: "/sanctuary/$roomSlug/keeper", params: { roomSlug: nextSlug } });
    } else if (pathname.includes("/characters")) {
      navigate({ to: "/sanctuary/$roomSlug/characters", params: { roomSlug: nextSlug } });
    } else if (pathname.includes("/admin")) {
      navigate({ to: "/sanctuary/$roomSlug/admin", params: { roomSlug: nextSlug } });
    } else if (pathname.includes("/settings")) {
      navigate({ to: "/sanctuary/$roomSlug/settings", params: { roomSlug: nextSlug } });
    } else if (pathname.includes("/chapters")) {
      navigate({ to: "/sanctuary/$roomSlug/chapters", params: { roomSlug: nextSlug } });
    } else {
      navigate({ to: "/sanctuary/$roomSlug", params: { roomSlug: nextSlug } });
    }
  };

  if (isLoading) {
    return (
      <div className="container mx-auto px-4 py-24 text-center text-muted-foreground">
        Entering the Sanctuary…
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

  return (
    <div className="min-h-screen bg-background">
      {/* Sanctuary Sub-Header & Navigation */}
      <div className="sticky top-16 z-30 border-b border-border/50 backdrop-blur-md bg-card/60">
        <div className="container mx-auto px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Link
              to="/"
              className="text-xs text-muted-foreground hover:text-foreground flex items-center gap-1.5 px-2.5 py-1 rounded bg-muted/40 hover:bg-muted transition-colors"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Truth Chronicles Hub</span>
            </Link>

            <span className="text-border">|</span>

            <div className="flex items-center gap-2 flex-wrap">
              {allRooms.length > 1 ? (
                <Select value={roomSlug} onValueChange={handleSwitchSanctuary}>
                  <SelectTrigger
                    aria-label="Switch Sanctuary"
                    className="h-8 w-auto min-w-[190px] max-w-[280px] border-primary/40 bg-background/60 text-xs font-display font-bold text-glow"
                  >
                    <ArrowLeftRight className="h-3.5 w-3.5 text-primary mr-1.5 shrink-0" />
                    <SelectValue placeholder={room.title} />
                  </SelectTrigger>
                  <SelectContent>
                    {allRooms.map((r) => (
                      <SelectItem key={r.slug} value={r.slug}>
                        {r.title}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              ) : (
                <span className="font-display font-bold text-sm md:text-base text-glow">
                  {room.title}
                </span>
              )}
              <Badge variant="outline" className="text-[10px] py-0 px-2 border-primary/40 text-primary">
                {room.genre || "Sanctuary"}
              </Badge>
              <span className="text-xs text-muted-foreground hidden sm:inline">
                by <strong className="text-foreground">{room.author_name}</strong>
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1 overflow-x-auto text-xs font-sans">
            <Link
              to="/sanctuary/$roomSlug"
              params={{ roomSlug }}
              activeProps={{ className: "text-primary bg-primary/10 font-medium" }}
              className="px-3 py-1.5 rounded-md text-muted-foreground hover:text-foreground transition-colors flex items-center gap-1.5"
            >
              <Moon className="h-3.5 w-3.5" /> Overview
            </Link>

            <Link
              to="/sanctuary/$roomSlug/chapters"
              params={{ roomSlug }}
              activeProps={{ className: "text-primary bg-primary/10 font-medium" }}
              className="px-3 py-1.5 rounded-md text-muted-foreground hover:text-foreground transition-colors flex items-center gap-1.5"
            >
              <BookOpen className="h-3.5 w-3.5" /> Chapters
            </Link>

            <Link
              to="/sanctuary/$roomSlug/keeper"
              params={{ roomSlug }}
              activeProps={{ className: "text-primary bg-primary/10 font-medium" }}
              className="px-3 py-1.5 rounded-md text-muted-foreground hover:text-foreground transition-colors flex items-center gap-1.5"
            >
              <Eye className="h-3.5 w-3.5" /> The Keeper
            </Link>

            <Link
              to="/sanctuary/$roomSlug/characters"
              params={{ roomSlug }}
              activeProps={{ className: "text-primary bg-primary/10 font-medium" }}
              className="px-3 py-1.5 rounded-md text-muted-foreground hover:text-foreground transition-colors flex items-center gap-1.5"
            >
              <Bot className="h-3.5 w-3.5" /> Characters
            </Link>

            <Link
              to="/sanctuary/$roomSlug/admin"
              params={{ roomSlug }}
              activeProps={{ className: "text-primary bg-primary/10 font-medium" }}
              className="px-3 py-1.5 rounded-md text-muted-foreground hover:text-foreground transition-colors flex items-center gap-1.5"
            >
              <ShieldCheck className="h-3.5 w-3.5 text-primary" /> Scriptorium
            </Link>

            <Link
              to="/sanctuary/$roomSlug/settings"
              params={{ roomSlug }}
              activeProps={{ className: "text-primary bg-primary/10 font-medium" }}
              className="px-3 py-1.5 rounded-md text-muted-foreground hover:text-foreground transition-colors flex items-center gap-1.5"
            >
              <Settings className="h-3.5 w-3.5" /> Host Keys
            </Link>
          </div>
        </div>
      </div>

      {/* Main Sanctuary View */}
      <Outlet />
    </div>
  );
}
