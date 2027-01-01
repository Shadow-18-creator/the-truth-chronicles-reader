import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { fetchRooms, type Room } from "@/lib/rooms";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Search, Sparkles, BookOpen, ArrowRight, ShieldCheck, User } from "lucide-react";

export const Route = createFileRoute("/explore")({
  head: () => ({
    meta: [
      { title: "Explore Author Sanctuaries — The Truth Chronicles Network" },
      {
        name: "description",
        content: "Discover independent serialized novels, author rooms, and mystical companions.",
      },
    ],
  }),
  component: ExplorePage,
});

function ExplorePage() {
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedGenre, setSelectedGenre] = useState<string>("All");

  const { data: rooms = [], isLoading } = useQuery({
    queryKey: ["explore-rooms", searchTerm],
    queryFn: () => fetchRooms(searchTerm),
  });

  const genres = [
    "All",
    ...(Array.from(new Set(rooms.map((r) => r.genre).filter(Boolean))) as string[]),
  ];

  const filteredRooms =
    selectedGenre === "All" ? rooms : rooms.filter((r) => r.genre === selectedGenre);

  return (
    <div className="container mx-auto max-w-6xl px-4 py-12">
      <div className="text-center max-w-2xl mx-auto space-y-4">
        <Badge
          variant="outline"
          className="border-primary/40 text-primary py-1 px-3 text-xs tracking-widest uppercase"
        >
          ✦ The Author Multiverse
        </Badge>
        <h1 className="font-display text-4xl md:text-5xl font-bold text-glow tracking-tight">
          Explore Author Sanctuaries
        </h1>
        <p className="text-muted-foreground text-sm md:text-base">
          Step into isolated story chambers crafted by independent scribes. Each sanctuary houses
          its own chapters, dedicated Keeper companion, and secret lore.
        </p>

        {/* Search Bar */}
        <div className="relative max-w-xl mx-auto mt-6">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-5 w-5 text-muted-foreground" />
          <Input
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search by author name, novel title, or mystical keywords..."
            className="pl-11 pr-4 py-6 text-base rounded-full bg-card/60 border-border/80 focus:border-primary/80 backdrop-blur-md shadow-lg"
          />
        </div>

        {/* Genre Tags */}
        <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
          {genres.map((g) => (
            <button
              key={g}
              onClick={() => setSelectedGenre(g)}
              className={`px-3 py-1 rounded-full text-xs font-sans transition-all ${
                selectedGenre === g
                  ? "bg-primary text-primary-foreground font-semibold shadow-md shadow-primary/20"
                  : "bg-muted/50 text-muted-foreground hover:bg-muted hover:text-foreground"
              }`}
            >
              {g}
            </button>
          ))}
        </div>
      </div>

      {/* Room Directory Grid */}
      <div className="mt-14">
        {isLoading ? (
          <div className="text-center py-20 text-muted-foreground">
            Searching the astral archives…
          </div>
        ) : filteredRooms.length === 0 ? (
          <div className="text-center py-20 border border-dashed border-border/60 rounded-2xl max-w-md mx-auto">
            <BookOpen className="h-10 w-10 text-muted-foreground/60 mx-auto mb-3" />
            <h3 className="font-display text-lg font-semibold">No Sanctuaries Found</h3>
            <p className="text-xs text-muted-foreground mt-1">
              Try adjusting your search query or filter.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {filteredRooms.map((room) => (
              <div
                key={room.slug}
                className="group relative overflow-hidden p-6 rounded-2xl border border-border/60 bg-gradient-to-b from-card/80 to-card/40 backdrop-blur-md hover:border-primary/60 transition-all duration-300 shadow-sm hover:shadow-xl hover:shadow-primary/5 flex flex-col justify-between"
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
                        {room.is_featured && (
                          <Badge className="bg-gold-gradient text-gold-foreground text-xs">
                            Featured
                          </Badge>
                        )}
                      </div>
                      <h2 className="font-display text-2xl font-bold group-hover:text-primary transition-colors mt-2">
                        {room.title}
                      </h2>

                      <div className="flex items-center gap-2 pt-1 text-sm text-muted-foreground">
                        <User className="h-4 w-4 text-primary" />
                        <span>
                          Author: <strong className="text-foreground">{room.author_name}</strong>
                        </span>
                      </div>

                      {room.description && (
                        <p className="pt-3 text-sm text-muted-foreground line-clamp-3 leading-relaxed">
                          {room.description}
                        </p>
                      )}
                    </div>

                    {room.cover_url && /^https?:\/\//i.test(room.cover_url) && (
                      <img
                        src={room.cover_url}
                        alt={`${room.title} cover`}
                        loading="lazy"
                        className="w-20 sm:w-24 aspect-[2/3] shrink-0 rounded-lg object-cover border border-border/60 shadow-lg"
                      />
                    )}
                  </div>

                  {room.tags && room.tags.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 mt-4">
                      {room.tags.map((tag) => (
                        <span
                          key={tag}
                          className="text-[11px] px-2 py-0.5 rounded-md bg-muted/40 text-muted-foreground"
                        >
                          #{tag}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                <div className="relative z-10 mt-8 pt-4 border-t border-border/40 flex items-center justify-between">
                  <div className="text-xs text-muted-foreground">
                    Keeper AI Companion:{" "}
                    <span className="text-emerald-400 font-medium">Active</span>
                  </div>
                  <Button
                    asChild
                    className="bg-gold-gradient text-gold-foreground group-hover:shadow-md"
                  >
                    <Link
                      to="/sanctuary/$roomSlug"
                      params={{ roomSlug: room.slug }}
                      className="flex items-center gap-1.5"
                    >
                      Enter Sanctuary <ArrowRight className="h-4 w-4" />
                    </Link>
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
