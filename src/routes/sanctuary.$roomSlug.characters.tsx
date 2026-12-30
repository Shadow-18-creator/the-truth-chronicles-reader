import { createFileRoute, useParams } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { fetchRoomBySlug } from "@/lib/rooms";
import { getAvailableCharacters, getManageableCharacters } from "@/lib/character.functions";
import { useAuth } from "@/lib/auth-context";
import { CharacterChatWidget } from "@/components/CharacterChatWidget";
import { CharacterAvatar } from "@/components/CharacterAvatar";
import { AdminPersonaDrawer } from "@/components/AdminPersonaDrawer";
import { Badge } from "@/components/ui/badge";
import { Sparkles, Users } from "lucide-react";

export const Route = createFileRoute("/sanctuary/$roomSlug/characters")({
  component: SanctuaryCharactersPage,
});

function SanctuaryCharactersPage() {
  const { roomSlug } = useParams({ from: "/sanctuary/$roomSlug/characters" });
  const { user, isAdmin } = useAuth();
  const getCharsFn = useServerFn(getAvailableCharacters);
  const getManageableCharsFn = useServerFn(getManageableCharacters);
  const [selectedId, setSelectedId] = useState<string | undefined>(undefined);

  const { data: room } = useQuery({
    queryKey: ["sanctuary-room", roomSlug],
    queryFn: () => fetchRoomBySlug(roomSlug),
  });

  const { data: characters = [] } = useQuery({
    queryKey: ["available-characters", roomSlug],
    queryFn: () => getCharsFn({ data: { roomSlug } }),
  });

  const canTrain = Boolean(isAdmin || (user && room && room.author_id === user.id));

  const { data: manageableCharacters = [] } = useQuery({
    queryKey: ["manageable-characters", roomSlug],
    enabled: canTrain,
    queryFn: () => getManageableCharsFn({ data: { roomSlug } }),
  });

  if (!room) return null;

  return (
    <div className="container mx-auto px-4 py-10 max-w-5xl space-y-8">
      <header className="border-b border-border/40 pb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <Badge variant="outline" className="text-xs text-primary border-primary/40 mb-2">
            {room.title}
          </Badge>
          <h1 className="font-display text-3xl sm:text-4xl font-bold text-glow flex items-center gap-2.5">
            <Users className="h-7 w-7 text-primary" />
            Character Personas
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Speak directly with characters trained by {room.author_name}.
          </p>
        </div>

        {canTrain && (
          <AdminPersonaDrawer roomSlug={roomSlug} existingCharacters={manageableCharacters} />
        )}
      </header>

      {characters.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {characters.map((ch) => (
            <button
              key={ch.character_id}
              type="button"
              onClick={() => setSelectedId(ch.character_id)}
              className={`text-left rounded-xl border p-4 transition-all ${
                selectedId === ch.character_id
                  ? "border-primary bg-primary/10 shadow-md"
                  : "border-border/50 bg-card/50 hover:border-primary/40"
              }`}
            >
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <div className="flex items-center gap-2.5 min-w-0">
                  <CharacterAvatar
                    name={ch.character_name}
                    avatarUrl={ch.avatar_url}
                    className="h-9 w-9"
                  />
                  <span className="font-display font-bold text-base text-foreground truncate">
                    {ch.character_name}
                  </span>
                </div>
                <Sparkles className="h-3.5 w-3.5 text-primary shrink-0" />
              </div>
              <p className="text-xs text-muted-foreground font-body italic line-clamp-2">
                {ch.event_context}
              </p>
            </button>
          ))}
        </div>
      )}

      <CharacterChatWidget roomSlug={roomSlug} defaultCharacterId={selectedId} />
    </div>
  );
}
