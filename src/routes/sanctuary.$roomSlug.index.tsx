import { createFileRoute, Link, useParams } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { fetchRoomBySlug } from "@/lib/rooms";
import { getRoomChapters } from "@/lib/room-data.functions";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import {
  buildSanctuaryInviteText,
  getLastRead,
  getReadingStreak,
  type LastReadEntry,
} from "@/lib/reader-experience";
import {
  BookOpen,
  Eye,
  ShieldCheck,
  ArrowRight,
  Feather,
  MessageSquare,
  Users,
  Flame,
  Share2,
  Play,
} from "lucide-react";

export const Route = createFileRoute("/sanctuary/$roomSlug/")({
  component: SanctuaryIndexPage,
});

function SanctuaryIndexPage() {
  const { roomSlug } = useParams({ from: "/sanctuary/$roomSlug/" });
  const fetchChapters = useServerFn(getRoomChapters);

  const { data: room } = useQuery({
    queryKey: ["sanctuary-room", roomSlug],
    queryFn: () => fetchRoomBySlug(roomSlug),
  });

  const { data: chapters = [] } = useQuery({
    queryKey: ["sanctuary-chapters", roomSlug],
    queryFn: () => fetchChapters({ data: { roomSlug } }),
  });

  const [lastRead, setLastRead] = useState<LastReadEntry | null>(null);
  const [streak, setStreak] = useState(0);

  useEffect(() => {
    setLastRead(getLastRead(roomSlug));
    setStreak(getReadingStreak());
  }, [roomSlug]);

  if (!room) return null;

  const latestChapter = chapters[chapters.length - 1] ?? chapters[0];

  const handleCopyInvite = () => {
    const url = typeof window !== "undefined" ? window.location.href : "";
    const text = buildSanctuaryInviteText(room.title, room.author_name, url);
    navigator.clipboard
      ?.writeText(text)
      .then(() => toast.success("Sanctuary invite copied to clipboard."))
      .catch(() => toast.error("Could not copy invite."));
  };

  return (
    <div>
      {/* Sanctuary Hero Banner */}
      <section className="relative overflow-hidden border-b border-border/40 py-14 sm:py-20 md:py-28 bg-gradient-to-b from-card/40 via-background to-background">
        <div className="container mx-auto px-4 text-center max-w-4xl space-y-5 sm:space-y-6">
          <div className="flex flex-wrap items-center justify-center gap-2">
            <Badge
              variant="outline"
              className="border-primary/50 text-primary uppercase tracking-widest text-xs py-1 px-3"
            >
              ✦ {room.genre || "Author Sanctuary"}
            </Badge>
            {room.is_featured && (
              <Badge className="bg-gold-gradient text-gold-foreground text-xs">
                Featured Universe
              </Badge>
            )}
            {streak > 0 && (
              <Badge
                variant="outline"
                className="border-amber-500/40 text-amber-400 text-xs py-1 px-2.5 gap-1"
              >
                <Flame className="h-3.5 w-3.5" /> {streak} day streak
              </Badge>
            )}
          </div>

          <h1 className="font-display text-3xl sm:text-5xl md:text-6xl lg:text-7xl font-bold text-glow tracking-tight leading-tight">
            {room.title}
          </h1>

          <div className="flex items-center justify-center gap-2 text-muted-foreground text-sm md:text-base">
            <Feather className="h-4 w-4 text-primary" />
            <span>
              Scribed by <strong className="text-foreground">{room.author_name}</strong>
            </span>
          </div>

          {room.description && (
            <p className="font-body text-lg md:text-xl italic text-muted-foreground max-w-2xl mx-auto leading-relaxed">
              "{room.description}"
            </p>
          )}

          {/* Action CTAs */}
          <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center justify-center gap-3 sm:gap-4 pt-4">
            {lastRead && (
              <Button
                asChild
                size="lg"
                className="bg-gold-gradient text-gold-foreground font-sans px-8 shadow-lg shadow-primary/10"
              >
                <Link
                  to="/sanctuary/$roomSlug/chapters/$chapterSlug"
                  params={{ roomSlug, chapterSlug: lastRead.chapterSlug }}
                >
                  <Play className="h-4 w-4 mr-2" /> Continue Ch. {lastRead.chapterNumber}
                </Link>
              </Button>
            )}
            {latestChapter ? (
              <Button
                asChild
                size="lg"
                variant={lastRead ? "outline" : "default"}
                className={
                  lastRead
                    ? "border-primary/40 hover:bg-primary/10 px-6"
                    : "bg-gold-gradient text-gold-foreground font-sans px-8 shadow-lg shadow-primary/10"
                }
              >
                <Link
                  to="/sanctuary/$roomSlug/chapters/$chapterSlug"
                  params={{ roomSlug, chapterSlug: latestChapter.slug }}
                >
                  <BookOpen className="h-4 w-4 mr-2" /> Read Chapter {latestChapter.number}
                </Link>
              </Button>
            ) : (
              <Button
                asChild
                size="lg"
                className="bg-gold-gradient text-gold-foreground font-sans px-8"
              >
                <Link to="/sanctuary/$roomSlug/chapters" params={{ roomSlug }}>
                  <BookOpen className="h-4 w-4 mr-2" /> View Chapters
                </Link>
              </Button>
            )}

            <Button
              type="button"
              size="lg"
              variant="outline"
              onClick={handleCopyInvite}
              className="border-border hover:bg-card px-5"
            >
              <Share2 className="h-4 w-4 mr-2 text-primary" /> Copy Invite
            </Button>

            <Button
              asChild
              size="lg"
              variant="outline"
              className="border-primary/40 hover:bg-primary/10 px-8"
            >
              <Link to="/sanctuary/$roomSlug/keeper" params={{ roomSlug }}>
                <Eye className="h-4 w-4 mr-2 text-primary" /> Speak with The Keeper
              </Link>
            </Button>

            <Button
              asChild
              size="lg"
              variant="outline"
              className="border-primary/40 hover:bg-primary/10 px-6"
            >
              <Link to="/sanctuary/$roomSlug/halls" params={{ roomSlug }}>
                <MessageSquare className="h-4 w-4 mr-2 text-primary" /> Author Room
              </Link>
            </Button>

            <Button
              asChild
              size="lg"
              variant="outline"
              className="border-primary/40 hover:bg-primary/10 px-6"
            >
              <Link to="/sanctuary/$roomSlug/characters" params={{ roomSlug }}>
                <Users className="h-4 w-4 mr-2 text-primary" /> Characters
              </Link>
            </Button>

            <Button
              asChild
              size="lg"
              variant="outline"
              className="border-border hover:bg-card px-6"
            >
              <Link to="/sanctuary/$roomSlug/admin" params={{ roomSlug }}>
                <ShieldCheck className="h-4 w-4 mr-2 text-primary" /> Scriptorium
              </Link>
            </Button>
          </div>

          {room.tags && room.tags.length > 0 && (
            <div className="flex flex-wrap items-center justify-center gap-1.5 pt-4">
              {room.tags.map((t) => (
                <span
                  key={t}
                  className="text-xs px-2.5 py-1 rounded-full bg-muted/40 text-muted-foreground border border-border/40"
                >
                  #{t}
                </span>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Chapters Preview Section */}
      <section className="container mx-auto px-4 py-16 max-w-5xl">
        <div className="flex items-center justify-between mb-8 border-b border-border/40 pb-4">
          <div>
            <h2 className="font-display text-2xl font-bold">Published Chapters</h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              Read serialized passages in this author chamber.
            </p>
          </div>
          <Button asChild variant="ghost" size="sm" className="text-primary hover:text-primary">
            <Link to="/sanctuary/$roomSlug/chapters" params={{ roomSlug }}>
              View all ({chapters.length}) <ArrowRight className="h-4 w-4 ml-1" />
            </Link>
          </Button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {chapters.map((ch) => (
            <Link
              key={ch.id}
              to="/sanctuary/$roomSlug/chapters/$chapterSlug"
              params={{ roomSlug, chapterSlug: ch.slug }}
              className="group p-6 rounded-xl border border-border/60 bg-card/50 backdrop-blur-sm hover:border-primary/60 transition-all hover:shadow-lg flex flex-col justify-between"
            >
              <div>
                <p className="font-sans text-xs uppercase tracking-[0.2em] text-primary mb-2">
                  Chapter {ch.number}
                </p>
                <h3 className="font-display text-xl font-bold group-hover:text-primary transition-colors">
                  {ch.title}
                </h3>
                <p className="font-body text-sm text-muted-foreground italic line-clamp-3 mt-3">
                  {ch.summary}
                </p>
              </div>

              <div className="mt-6 pt-3 border-t border-border/30 flex items-center justify-between text-xs text-muted-foreground">
                <span>Published {new Date(ch.published_at).toLocaleDateString()}</span>
                <span className="text-primary group-hover:translate-x-1 transition-transform flex items-center gap-1">
                  Read passage <ArrowRight className="h-3.5 w-3.5" />
                </span>
              </div>
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}
