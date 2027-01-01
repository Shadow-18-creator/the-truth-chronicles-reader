import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { fetchRooms, type Room } from "@/lib/rooms";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { useAuth } from "@/lib/auth-context";
import heroImg from "@/assets/hero-mystic.jpg";
import {
  BookOpen,
  MessagesSquare,
  Sparkles,
  ArrowRight,
  ShieldCheck,
  Search,
  Eye,
  Moon,
  Layers,
  Compass,
  User,
  Feather,
} from "lucide-react";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Truth Chronicles Reader App — Multi-Sanctuary Serial Platform" },
      {
        name: "description",
        content:
          "The central reader platform for independent author sanctuaries. Read serialized novels, consult dedicated Keeper companions, and explore mystical story universes.",
      },
      { property: "og:title", content: "Truth Chronicles Reader App" },
      {
        property: "og:description",
        content:
          "Discover independent author sanctuaries, read serialized chapters, and talk with Keeper AI companions.",
      },
    ],
  }),
  component: TruthChroniclesAppHome,
});

function TruthChroniclesAppHome() {
  const { isSuperAdmin } = useAuth();
  const [searchTerm, setSearchTerm] = useState("");

  const {
    data: rooms = [],
    isError,
    error,
  } = useQuery({
    queryKey: ["app-home-rooms", searchTerm],
    queryFn: () => fetchRooms(searchTerm),
  });

  return (
    <div className="min-h-screen bg-transparent">
      {/* Grand Gateway Hero */}
      <section className="relative isolate overflow-hidden border-b border-border/40">
        <div className="pointer-events-none absolute inset-0 z-0">
          <img
            src={heroImg}
            alt="Mystic Gateway"
            width={1920}
            height={1080}
            className="h-full w-full object-cover opacity-45"
          />
          <div className="absolute inset-0 bg-gradient-to-b from-background/40 via-background/70 to-background/90" />
        </div>

        <div className="relative z-10 container mx-auto px-4 py-28 md:py-40 text-center max-w-4xl space-y-6">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full border border-primary/40 bg-primary/10 text-primary text-xs uppercase tracking-[0.25em] font-sans">
            <Sparkles className="h-3.5 w-3.5" />
            <span>The Author Multiverse Gateway</span>
          </div>

          <h1 className="font-display text-4xl sm:text-6xl md:text-7xl lg:text-8xl font-bold text-glow leading-[1.08] tracking-tight">
            Truth Chronicles
            <span className="block mt-2 text-2xl sm:text-3xl md:text-4xl font-body italic text-muted-foreground font-normal">
              Reader Platform & Lore Sanctuaries
            </span>
          </h1>

          <p className="font-body text-lg sm:text-xl md:text-2xl italic text-muted-foreground max-w-2xl mx-auto leading-relaxed">
            "Step through the veils. Each sanctuary is a world unto itself—housing independent
            scrolls, secret lore, and its own Keeper companion."
          </p>

          {/* Quick Hub Navigation */}
          <div className="flex flex-wrap items-center justify-center gap-4 pt-4">
            <Button
              asChild
              size="lg"
              className="bg-gold-gradient text-gold-foreground font-sans px-8 glow-gold shadow-lg"
            >
              <Link to="/explore">
                <Compass className="h-4 w-4 mr-2" />
                Explore All Sanctuaries
              </Link>
            </Button>

            <Button
              asChild
              size="lg"
              variant="outline"
              className="font-sans px-8 border-primary/40 hover:bg-primary/10"
            >
              <Link to="/chat">
                <MessagesSquare className="h-4 w-4 mr-2" />
                Gather in the Halls
              </Link>
            </Button>

            {isSuperAdmin && (
              <Button
                asChild
                size="lg"
                variant="outline"
                className="font-sans px-6 border-primary/60 bg-primary/10 text-primary"
              >
                <Link to="/super-admin">
                  <ShieldCheck className="h-4 w-4 mr-2" />
                  Super Admin Hub
                </Link>
              </Button>
            )}
          </div>
        </div>
      </section>

      {/* Available Sanctuaries Side-by-Side Showcase */}
      <section className="container mx-auto px-4 py-20 max-w-6xl">
        <div className="text-center max-w-2xl mx-auto mb-12 space-y-2">
          <Badge
            variant="outline"
            className="text-xs uppercase tracking-widest border-primary/40 text-primary py-0.5 px-3"
          >
            ✦ Available Author Chambers
          </Badge>
          <h2 className="font-display text-3xl sm:text-4xl font-bold text-glow">
            Enter an Author Sanctuary
          </h2>
          <p className="text-sm text-muted-foreground">
            Each room operates as an independent serial novel universe with its own Scriptorium,
            chapter sequence, and Keeper AI.
          </p>

          {/* Search Bar */}
          <div className="relative max-w-md mx-auto pt-4">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search by author or novel title..."
              className="pl-10 pr-4 py-5 rounded-full bg-card/60 border-border/80 text-sm backdrop-blur-sm"
            />
          </div>
        </div>

        {/* Room Cards Showcase */}
        {isError && (
          <p role="alert" className="mb-6 text-center text-sm text-destructive">
            {error instanceof Error ? error.message : "Could not load sanctuaries."}
          </p>
        )}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
          {rooms.map((room) => {
            const isOriginal = room.slug === "the-boy-who-saw-the-truth";

            return (
              <div
                key={room.slug}
                className="group relative overflow-hidden rounded-2xl border border-border/60 bg-gradient-to-b from-card/90 to-card/50 backdrop-blur-md p-8 hover:border-primary/60 transition-all hover:shadow-2xl hover:shadow-primary/5 flex flex-col justify-between"
              >
                {room.banner_url && /^https?:\/\//i.test(room.banner_url) && (
                  <div className="pointer-events-none absolute inset-0 z-0">
                    <img
                      src={room.banner_url}
                      alt=""
                      className="h-full w-full object-cover opacity-25"
                    />
                    <div className="absolute inset-0 bg-gradient-to-b from-card/55 via-card/85 to-card" />
                  </div>
                )}
                <div className="relative z-10">
                  <div className="flex items-start justify-between gap-4">
                    <div className="space-y-1 min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <Badge variant="outline" className="text-xs border-primary/40 text-primary">
                          {room.genre || "Mystic"}
                        </Badge>
                        {isOriginal ? (
                          <Badge className="bg-gold-gradient text-gold-foreground text-xs font-semibold">
                            Primary Universe
                          </Badge>
                        ) : (
                          <Badge className="bg-primary/20 text-primary text-xs border border-primary/30">
                            Astral Sanctuary
                          </Badge>
                        )}
                      </div>
                      <h3 className="font-display text-2xl sm:text-3xl font-bold group-hover:text-primary transition-colors pt-2">
                        {room.title}
                      </h3>

                      <div className="flex items-center gap-2 pt-2 text-sm text-muted-foreground">
                        <Feather className="h-4 w-4 text-primary" />
                        <span>
                          Author: <strong className="text-foreground">{room.author_name}</strong>
                        </span>
                      </div>

                      {room.description && (
                        <p className="pt-3 font-body text-base text-muted-foreground italic leading-relaxed">
                          "{room.description}"
                        </p>
                      )}
                    </div>

                    {room.cover_url && /^https?:\/\//i.test(room.cover_url) && (
                      <img
                        src={room.cover_url}
                        alt={`${room.title} cover`}
                        loading="lazy"
                        className="w-20 sm:w-28 aspect-[2/3] shrink-0 rounded-lg object-cover border border-border/60 shadow-lg"
                      />
                    )}
                  </div>

                  {/* Room Tags */}
                  {room.tags && room.tags.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 mt-5">
                      {room.tags.map((tag) => (
                        <span
                          key={tag}
                          className="text-xs px-2.5 py-0.5 rounded-md bg-muted/50 text-muted-foreground border border-border/40"
                        >
                          #{tag}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                {/* Room Action Grid */}
                <div className="relative z-10 mt-8 pt-6 border-t border-border/40 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs text-muted-foreground">
                      <Eye className="h-4 w-4 text-primary" />
                      <span>
                        Keeper AI: <strong className="text-emerald-400">Ready</strong>
                      </span>
                    </div>

                    <Button
                      asChild
                      size="sm"
                      className="bg-gold-gradient text-gold-foreground font-semibold px-5"
                    >
                      <Link to="/sanctuary/$roomSlug" params={{ roomSlug: room.slug }}>
                        Enter Sanctuary <ArrowRight className="h-4 w-4 ml-1.5" />
                      </Link>
                    </Button>
                  </div>

                  <div className="grid grid-cols-3 gap-2 pt-1 text-center text-xs">
                    <Button
                      asChild
                      variant="outline"
                      size="sm"
                      className="w-full text-[11px] py-1 h-8"
                    >
                      <Link to="/sanctuary/$roomSlug/chapters" params={{ roomSlug: room.slug }}>
                        <BookOpen className="h-3 w-3 mr-1" /> Chapters
                      </Link>
                    </Button>

                    <Button
                      asChild
                      variant="outline"
                      size="sm"
                      className="w-full text-[11px] py-1 h-8"
                    >
                      <Link to="/sanctuary/$roomSlug/keeper" params={{ roomSlug: room.slug }}>
                        <Eye className="h-3 w-3 mr-1 text-primary" /> The Keeper
                      </Link>
                    </Button>

                    <Button
                      asChild
                      variant="outline"
                      size="sm"
                      className="w-full text-[11px] py-1 h-8"
                    >
                      <Link to="/sanctuary/$roomSlug/admin" params={{ roomSlug: room.slug }}>
                        <ShieldCheck className="h-3 w-3 mr-1 text-primary" /> Scriptorium
                      </Link>
                    </Button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Platform Pillars */}
      <section className="container mx-auto px-4 py-20 border-t border-border/40">
        <div className="grid md:grid-cols-3 gap-10 text-center max-w-5xl mx-auto">
          <div className="space-y-3">
            <div className="inline-flex h-14 w-14 items-center justify-center rounded-2xl border border-primary/40 bg-primary/5 text-primary glow-gold">
              <Layers className="h-7 w-7" />
            </div>
            <h3 className="font-display text-xl font-bold">Independent Author Rooms</h3>
            <p className="font-body text-sm text-muted-foreground leading-relaxed">
              Every author governs their own chamber with their personal Scriptorium, chapter
              sequence, and custom lore rules.
            </p>
          </div>

          <div className="space-y-3">
            <div className="inline-flex h-14 w-14 items-center justify-center rounded-2xl border border-primary/40 bg-primary/5 text-primary glow-gold">
              <Eye className="h-7 w-7" />
            </div>
            <h3 className="font-display text-xl font-bold">Dedicated Keeper AI</h3>
            <p className="font-body text-sm text-muted-foreground leading-relaxed">
              Each sanctuary houses its own Keeper companion, trained exclusively on that author's
              published story universe.
            </p>
          </div>

          <div className="space-y-3">
            <div className="inline-flex h-14 w-14 items-center justify-center rounded-2xl border border-primary/40 bg-primary/5 text-primary glow-gold">
              <Compass className="h-7 w-7" />
            </div>
            <h3 className="font-display text-xl font-bold">Unified Reader Ledger</h3>
            <p className="font-body text-sm text-muted-foreground leading-relaxed">
              Seekers browse, bookmark, review, and converse across multiple novel universes under a
              single reader identity.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
