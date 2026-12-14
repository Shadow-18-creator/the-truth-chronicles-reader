import { createFileRoute, Link, useParams } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { fetchRoomBySlug } from "@/lib/rooms";
import { getRoomChapters } from "@/lib/room-data.functions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ArrowLeft, BookOpen, ArrowRight } from "lucide-react";

export const Route = createFileRoute("/sanctuary/$roomSlug/chapters/")({
  component: SanctuaryChaptersIndex,
});

function SanctuaryChaptersIndex() {
  const { roomSlug } = useParams({ from: "/sanctuary/$roomSlug/chapters/" });
  const fetchChapters = useServerFn(getRoomChapters);

  const { data: room } = useQuery({
    queryKey: ["sanctuary-room", roomSlug],
    queryFn: () => fetchRoomBySlug(roomSlug),
  });

  const { data: chapters = [], isLoading } = useQuery({
    queryKey: ["sanctuary-chapters", roomSlug],
    queryFn: () => fetchChapters({ data: { roomSlug } }),
  });

  if (!room) return null;

  return (
    <div className="container mx-auto px-4 py-12 max-w-4xl">
      <div className="border-b border-border/40 pb-6 mb-8 flex items-center justify-between">
        <div>
          <div className="flex items-center gap-2 mb-2">
            <Badge variant="outline" className="text-xs text-primary border-primary/40">
              {room.title}
            </Badge>
          </div>
          <h1 className="font-display text-3xl md:text-4xl font-bold text-glow">
            Archive of Chapters
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Complete sequence of published scrolls and passages by {room.author_name}.
          </p>
        </div>

        <Button asChild variant="outline" size="sm">
          <Link to="/sanctuary/$roomSlug" params={{ roomSlug }}>
            <ArrowLeft className="h-4 w-4 mr-1.5" /> Sanctuary Overview
          </Link>
        </Button>
      </div>

      {isLoading ? (
        <div className="text-center py-20 text-muted-foreground">Unrolling the scrolls…</div>
      ) : chapters.length === 0 ? (
        <div className="text-center py-20 border border-dashed border-border/60 rounded-xl">
          <BookOpen className="h-10 w-10 text-muted-foreground/50 mx-auto mb-3" />
          <h3 className="font-display text-lg font-semibold">No Chapters Scribed Yet</h3>
          <p className="text-xs text-muted-foreground mt-1">
            The author has not yet published chapters in this chamber.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {chapters.map((ch) => (
            <Link
              key={ch.id}
              to="/sanctuary/$roomSlug/chapters/$chapterSlug"
              params={{ roomSlug, chapterSlug: ch.slug }}
              className="group p-6 rounded-xl border border-border/50 bg-card/40 hover:bg-card/70 hover:border-primary/50 transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-4 block"
            >
              <div className="space-y-1 max-w-2xl">
                <div className="flex items-center gap-2 text-xs font-sans text-primary uppercase tracking-widest">
                  <span>Chapter {ch.number}</span>
                  <span>&bull;</span>
                  <span>{new Date(ch.published_at).toLocaleDateString()}</span>
                </div>
                <h2 className="font-display text-xl font-bold group-hover:text-primary transition-colors">
                  {ch.title}
                </h2>
                {ch.summary && (
                  <p className="font-body text-sm text-muted-foreground italic line-clamp-2">
                    {ch.summary}
                  </p>
                )}
              </div>

              <div className="shrink-0 flex items-center">
                <Button
                  size="sm"
                  variant="ghost"
                  className="text-primary group-hover:translate-x-1 transition-transform"
                >
                  Read <ArrowRight className="h-4 w-4 ml-1.5" />
                </Button>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
