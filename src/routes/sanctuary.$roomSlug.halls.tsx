import { createFileRoute, Link, useParams } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { fetchRoomBySlug } from "@/lib/rooms";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { MessageSquare, ArrowRight, Feather, BookOpen, Globe } from "lucide-react";

export const Route = createFileRoute("/sanctuary/$roomSlug/halls")({
  component: SanctuaryHallsPage,
});

function SanctuaryHallsPage() {
  const { roomSlug } = useParams({ from: "/sanctuary/$roomSlug/halls" });

  const { data: room } = useQuery({
    queryKey: ["sanctuary-room", roomSlug],
    queryFn: () => fetchRoomBySlug(roomSlug),
  });

  const { data: halls, isLoading } = useQuery({
    queryKey: ["sanctuary-halls", roomSlug],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("chat_rooms")
        .select("id, slug, name, description, kind")
        .order("kind", { ascending: true })
        .order("name", { ascending: true });
      if (error) throw new Error(error.message);
      return data ?? [];
    },
  });

  if (!room) return null;

  const authorRooms = (halls ?? []).filter((h) => h.kind === "author");
  const globalRooms = (halls ?? []).filter((h) => h.kind === "global");
  const chapterRooms = (halls ?? []).filter((h) => h.kind === "chapter");

  const renderGroup = (
    title: string,
    subtitle: string,
    icon: React.ReactNode,
    items: NonNullable<typeof halls>,
  ) => (
    <section className="space-y-3">
      <div className="flex items-center gap-2 border-b border-border/40 pb-2">
        {icon}
        <div>
          <h2 className="font-display text-xl font-bold">{title}</h2>
          <p className="text-xs text-muted-foreground">{subtitle}</p>
        </div>
      </div>

      {items.length === 0 ? (
        <p className="text-sm italic text-muted-foreground py-3">
          No rooms available in this hall yet.
        </p>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {items.map((h) => (
            <Link
              key={h.id}
              to="/chat/$slug"
              params={{ slug: h.slug }}
              className="group rounded-xl border border-border/50 bg-card/50 p-5 hover:border-primary/50 hover:bg-card transition-all flex items-center justify-between gap-4"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2 mb-1">
                  <Badge
                    variant="outline"
                    className="text-[10px] uppercase border-primary/40 text-primary"
                  >
                    {h.kind}
                  </Badge>
                  <h3 className="font-display text-lg group-hover:text-primary transition-colors truncate">
                    {h.name}
                  </h3>
                </div>
                {h.description && (
                  <p className="text-sm text-muted-foreground font-body italic line-clamp-2">
                    {h.description}
                  </p>
                )}
              </div>
              <ArrowRight className="h-4 w-4 text-muted-foreground group-hover:text-primary shrink-0" />
            </Link>
          ))}
        </div>
      )}
    </section>
  );

  return (
    <div className="container mx-auto px-4 py-12 max-w-5xl space-y-10">
      <header className="border-b border-border/40 pb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <Badge variant="outline" className="text-xs text-primary border-primary/40 mb-2">
            {room.title}
          </Badge>
          <h1 className="font-display text-3xl sm:text-4xl font-bold text-glow flex items-center gap-2.5">
            <MessageSquare className="h-7 w-7 text-primary" />
            Sanctuary Halls
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Enter the Author Room, Global Halls, and Chapter Rooms to discuss passages with fellow
            seekers.
          </p>
        </div>

        <Button asChild variant="outline" size="sm">
          <Link to="/chat">Open Full Hall Directory</Link>
        </Button>
      </header>

      {isLoading ? (
        <div className="py-12 text-center text-muted-foreground">Opening the halls…</div>
      ) : (
        <div className="space-y-10">
          {renderGroup(
            "Author Room",
            "Speak directly with the author and chronicle stewards.",
            <Feather className="h-5 w-5 text-primary" />,
            authorRooms,
          )}
          {renderGroup(
            "Global Halls",
            "Open gathering halls for seekers across the chronicle.",
            <Globe className="h-5 w-5 text-primary" />,
            globalRooms,
          )}
          {renderGroup(
            "Chapter Rooms",
            "Dedicated discussion chambers for individual chapters.",
            <BookOpen className="h-5 w-5 text-primary" />,
            chapterRooms,
          )}
        </div>
      )}
    </div>
  );
}
