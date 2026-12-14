import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth-context";
import { ChatRoomView } from "@/components/ChatRoomView";

export const Route = createFileRoute("/chat/$slug")({
  component: ChatRoom,
});

/** Global Hall room route; chapter-specific and sanctuary-author rooms are redirected. */
function ChatRoom() {
  const { slug } = Route.useParams();
  const { user } = useAuth();

  const { data: room } = useQuery({
    queryKey: ["room", slug],
    enabled: !!user,
    queryFn: async () => {
      const { data } = await supabase.from("chat_rooms").select("*").eq("slug", slug).maybeSingle();
      return data;
    },
  });

  if (!user) {
    return (
      <div className="p-8 text-center">
        <p className="text-muted-foreground">Sign in to read messages and join this hall.</p>
        <Link
          to="/auth"
          search={{ next: `/chat/${encodeURIComponent(slug)}` }}
          className="mt-3 inline-flex text-primary underline"
        >
          Sign in
        </Link>
      </div>
    );
  }

  if (!room) return <div className="p-8 text-muted-foreground">Loading room…</div>;

  if (room.kind === "chapter") {
    return (
      <div className="p-8 text-center space-y-2">
        <p className="font-display text-xl">Chapter Chat Retired</p>
        <p className="text-sm text-muted-foreground">
          Chapter-specific chat rooms have been removed. Use Whispers on chapter pages or join a
          Global Hall.
        </p>
        <Link to="/chat" className="inline-flex text-sm text-primary underline pt-2">
          Back to Global Halls
        </Link>
      </div>
    );
  }

  if (room.kind === "author") {
    return (
      <div className="p-8 text-center space-y-2">
        <p className="font-display text-xl">Sanctuary Author Room</p>
        <p className="text-sm text-muted-foreground">
          Author chat rooms are hosted exclusively inside each Sanctuary.
        </p>
        <Link to="/explore" className="inline-flex text-sm text-primary underline pt-2">
          Explore Sanctuaries
        </Link>
      </div>
    );
  }

  return <ChatRoomView room={room} />;
}
