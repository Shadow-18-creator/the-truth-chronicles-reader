import { createFileRoute, Link, useParams } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Crown } from "lucide-react";
import { useAuth } from "@/lib/auth-context";
import { fetchRoomBySlug } from "@/lib/rooms";
import { ensureSanctuaryAuthorHall } from "@/lib/chat.functions";
import { ChatRoomView } from "@/components/ChatRoomView";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/sanctuary/$roomSlug/halls")({
  component: SanctuaryAuthorHallPage,
});

/** Sanctuary-exclusive Author Chat Room hosted inside `/sanctuary/$roomSlug/halls`. */
function SanctuaryAuthorHallPage() {
  const { roomSlug } = useParams({ from: "/sanctuary/$roomSlug/halls" });
  const { user } = useAuth();
  const ensureHallFn = useServerFn(ensureSanctuaryAuthorHall);

  const { data: sanctuary } = useQuery({
    queryKey: ["sanctuary-room", roomSlug],
    queryFn: () => fetchRoomBySlug(roomSlug),
  });

  const { data: chatRoom, isLoading } = useQuery({
    queryKey: ["sanctuary-author-hall", roomSlug],
    enabled: !!user && !!sanctuary,
    queryFn: () => ensureHallFn({ data: { roomSlug, roomTitle: sanctuary?.title } }),
  });

  if (!sanctuary) return null;

  if (!user) {
    return (
      <div className="container mx-auto px-4 py-16 max-w-2xl text-center space-y-4">
        <Crown className="h-10 w-10 text-primary mx-auto" />
        <h1 className="font-display text-3xl text-glow">{sanctuary.title} — Author Room</h1>
        <p className="text-muted-foreground font-body italic">
          Sign in to enter this sanctuary&apos;s private Author Chat Room.
        </p>
        <Button asChild className="bg-gold-gradient text-gold-foreground">
          <Link to="/auth" search={{ next: `/sanctuary/${encodeURIComponent(roomSlug)}/halls` }}>
            Sign in
          </Link>
        </Button>
      </div>
    );
  }

  return (
    <div className="container mx-auto px-4 py-8 max-w-4xl">
      <div className="rounded-2xl border border-border/50 bg-card/50 backdrop-blur-md overflow-hidden shadow-xl">
        {isLoading || !chatRoom ? (
          <div className="py-24 text-center text-sm text-muted-foreground">
            Opening the Author Room…
          </div>
        ) : (
          <ChatRoomView
            room={chatRoom}
            sanctuaryAuthorId={sanctuary.author_id}
            placeholder={`Write in ${sanctuary.title}'s Author Room…`}
            heightClassName="h-[72vh]"
            header={
              <header className="px-6 py-4 border-b border-border/40 flex items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <Crown className="h-4 w-4 text-primary" />
                    <h1 className="font-display text-xl sm:text-2xl font-bold">{chatRoom.name}</h1>
                  </div>
                  <p className="text-xs text-muted-foreground font-body italic mt-0.5">
                    Sanctuary-exclusive Author Chat Room for {sanctuary.title}
                  </p>
                </div>
                <Badge
                  variant="outline"
                  className="text-xs border-primary/40 text-primary shrink-0"
                >
                  Author Room
                </Badge>
              </header>
            }
          />
        )}
      </div>
    </div>
  );
}
