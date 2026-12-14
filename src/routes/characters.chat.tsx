import { createFileRoute } from "@tanstack/react-router";
import { CharacterChatWidget } from "@/components/CharacterChatWidget";
import { AdminPersonaDrawer } from "@/components/AdminPersonaDrawer";
import { useAuth } from "@/lib/auth-context";
import { Sparkles } from "lucide-react";

export const Route = createFileRoute("/characters/chat")({
  component: CharactersChatPage,
});

function CharactersChatPage() {
  const { isAdmin } = useAuth();

  return (
    <div className="container mx-auto px-4 py-12 max-w-4xl space-y-8">
      <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-border/40 pb-6">
        <div>
          <p className="text-primary text-xs font-sans tracking-[0.3em] uppercase mb-2 flex items-center gap-1.5">
            <Sparkles className="h-3.5 w-3.5" /> Living Personas
          </p>
          <h1 className="font-display text-4xl text-glow">Commune with Characters</h1>
          <p className="font-body italic text-muted-foreground mt-1">
            Speak with compiled personas trained by the chronicle author.
          </p>
        </div>
        {isAdmin && <AdminPersonaDrawer />}
      </header>

      <CharacterChatWidget />
    </div>
  );
}
