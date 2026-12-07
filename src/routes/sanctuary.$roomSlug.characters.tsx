import { createFileRoute, useParams } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { fetchRoomBySlug } from "@/lib/rooms";
import { CharacterChatWidget } from "@/components/CharacterChatWidget";
import { AdminPersonaDrawer } from "@/components/AdminPersonaDrawer";
import { useAuth } from "@/lib/auth-context";
import { Badge } from "@/components/ui/badge";

export const Route = createFileRoute("/sanctuary/$roomSlug/characters")({
  component: SanctuaryCharactersPage,
});

function SanctuaryCharactersPage() {
  const { roomSlug } = useParams({ from: "/sanctuary/$roomSlug/characters" });
  const { isAdmin } = useAuth();

  const { data: room } = useQuery({
    queryKey: ["sanctuary-room", roomSlug],
    queryFn: () => fetchRoomBySlug(roomSlug),
  });

  if (!room) return null;

  return (
    <div className="container mx-auto px-3 sm:px-4 py-8 sm:py-10 max-w-5xl">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <div>
          <Badge variant="outline" className="text-xs text-primary border-primary/40 mb-2">
            {room.title}
          </Badge>
          <h1 className="font-display text-3xl sm:text-4xl font-bold text-glow">
            Character Echoes
          </h1>
          <p className="font-body italic text-muted-foreground mt-1 text-sm sm:text-base">
            Speak directly with the compiled souls and voices of {room.title}.
          </p>
        </div>

        {isAdmin && (
          <div className="self-start sm:self-center">
            <AdminPersonaDrawer />
          </div>
        )}
      </div>

      <CharacterChatWidget key={roomSlug} />
    </div>
  );
}
