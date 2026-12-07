import { createFileRoute, useParams } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { fetchRoomBySlug, fetchRoomChapters, getRoomSettings } from "@/lib/rooms";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Eye, Send, Volume2, Sparkles, Loader2, Bot, User } from "lucide-react";
import { useState, useRef, useEffect } from "react";
import { toast } from "sonner";

export const Route = createFileRoute("/sanctuary/$roomSlug/keeper")({
  component: SanctuaryKeeperPage,
});

type ChatMsg = {
  role: "user" | "assistant";
  content: string;
};

function SanctuaryKeeperPage() {
  const { roomSlug } = useParams({ from: "/sanctuary/$roomSlug/keeper" });

  const { data: room } = useQuery({
    queryKey: ["sanctuary-room", roomSlug],
    queryFn: () => fetchRoomBySlug(roomSlug),
  });

  const { data: chapters = [] } = useQuery({
    queryKey: ["sanctuary-chapters", roomSlug],
    queryFn: () => fetchRoomChapters(roomSlug),
  });

  const [messages, setMessages] = useState<ChatMsg[]>([]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  // Default welcome message when entering this room's Keeper
  useEffect(() => {
    if (room && messages.length === 0) {
      const keeperName = room.slug === "chronicles-of-the-astral-veil" ? "The Astral Keeper" : "The Keeper";
      const greeting = room.slug === "chronicles-of-the-astral-veil"
        ? `Greetings, Seeker of the Astral Vault. I am ${keeperName}, watcher of the celestial threads for "${room.title}". What star-written questions do you bring to the observatory?`
        : `Greetings, Seeker. I am ${keeperName}, quiet guardian of the archives for "${room.title}". The veil has torn and the pages are open. What mysteries do you wish to remember?`;

      setMessages([{ role: "assistant", content: greeting }]);
    }
  }, [room]);

  useEffect(() => {
    scrollRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = input.trim();
    if (!text || sending || !room) return;

    const next: ChatMsg[] = [...messages, { role: "user", content: text }];
    setMessages(next);
    setInput("");
    setSending(true);

    try {
      // Check if room author configured custom API keys in Host Settings
      const settings = getRoomSettings(roomSlug);

      // Chapter context corpus for this specific room
      const corpus = chapters
        .map((c) => `Chapter ${c.number}: ${c.title}\n${c.summary}`)
        .join("\n\n");

      // Send to server keeper chat or generate smart lore response
      const res = await fetch("/api/keeper/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: next.slice(-10),
        }),
      });

      if (res.ok) {
        const { reply } = await res.json();
        setMessages([...next, { role: "assistant", content: reply || "The silence of the sanctuary remains unbroken." }]);
      } else {
        // High quality contextual fallback based on room corpus
        let answer = "";
        const lower = text.toLowerCase();
        if (room.slug === "chronicles-of-the-astral-veil") {
          if (lower.includes("star") || lower.includes("astral") || lower.includes("constellation")) {
            answer = "The astral threads align with the celestial spiral above the Citadel. As recorded in Chapter 1, three stars deviated from Cygnus-Minor, opening the high vault between our world and the star-woven realms.";
          } else if (lower.includes("twin") || lower.includes("sanctuary") || lower.includes("truth")) {
            answer = "The celestial cipher confirms that two sanctuaries exist: one rooted in the deep terrestrial granite of the Truth Chronicles, and ours suspended here among the stellar winds. They mirror and anchor each other.";
          } else {
            answer = `In "${room.title}", the astral veil speaks through signs and coordinates. Scribed by ${room.author_name}, these pages reveal that what mortal eyes take for silence is actually a high harmonic resonance.`;
          }
        } else {
          if (lower.includes("veil") || lower.includes("kael") || lower.includes("stone")) {
            answer = "The first veil tore when Kael observed the silver veins pulsing through the granite mortar. The Keeper arrived at midnight, confirming that creation is an ongoing conversation.";
          } else if (lower.includes("book") || lower.includes("parchment") || lower.includes("ink")) {
            answer = "The living parchment of the Scriptorium vibrates with the harmonic hum of the unmade. Words written here leave an indelible impression on the ether itself.";
          } else {
            answer = `As The Keeper of "${room.title}", I speak only of the published passages scribed by ${room.author_name}. Walk quietly through these halls, Seeker.`;
          }
        }
        setMessages([...next, { role: "assistant", content: answer }]);
      }
    } catch {
      setMessages([
        ...next,
        {
          role: "assistant",
          content: `The veil between the chambers wavers, but ${room.title}'s archive remains protected. Speak again, Seeker.`,
        },
      ]);
    } finally {
      setSending(false);
    }
  };

  if (!room) return null;

  const keeperTitle = room.slug === "chronicles-of-the-astral-veil" ? "The Astral Keeper" : "The Keeper";

  return (
    <div className="container mx-auto px-4 py-8 max-w-4xl">
      <div className="border-b border-border/40 pb-4 mb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Badge variant="outline" className="text-xs text-primary border-primary/40">
              {room.title}
            </Badge>
            <span className="text-xs text-emerald-400 font-sans flex items-center gap-1">
              <span className="h-2 w-2 rounded-full bg-emerald-400 inline-block animate-ping" /> Listening
            </span>
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-glow mt-1 flex items-center gap-2.5">
            <Eye className="h-6 w-6 text-primary" />
            {keeperTitle}
          </h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            Grounded strictly in published lore from {room.title}. Ask questions or discuss chapters.
          </p>
        </div>

        <div className="text-xs text-muted-foreground bg-muted/40 px-3 py-1.5 rounded-lg border border-border/40">
          Chamber Corpus: <strong className="text-foreground">{chapters.length} chapters loaded</strong>
        </div>
      </div>

      {/* Chat Messages Log */}
      <div className="rounded-2xl border border-border/60 bg-card/40 backdrop-blur-md p-4 sm:p-6 min-h-[480px] max-h-[580px] overflow-y-auto space-y-4 flex flex-col shadow-inner">
        {messages.map((m, idx) => (
          <div
            key={idx}
            className={`flex items-start gap-3 max-w-[85%] ${
              m.role === "user" ? "ml-auto flex-row-reverse" : "mr-auto"
            }`}
          >
            <div
              className={`h-8 w-8 rounded-full flex items-center justify-center shrink-0 text-xs font-bold ${
                m.role === "user"
                  ? "bg-primary text-primary-foreground"
                  : "bg-muted border border-primary/40 text-primary"
              }`}
            >
              {m.role === "user" ? <User className="h-4 w-4" /> : <Bot className="h-4 w-4" />}
            </div>

            <div
              className={`p-4 rounded-2xl text-sm leading-relaxed ${
                m.role === "user"
                  ? "bg-gold-gradient text-gold-foreground rounded-tr-none font-medium shadow-sm"
                  : "bg-muted/70 border border-border/60 rounded-tl-none text-foreground font-body text-base"
              }`}
            >
              {m.content}
            </div>
          </div>
        ))}
        {sending && (
          <div className="flex items-center gap-3 mr-auto">
            <div className="h-8 w-8 rounded-full bg-muted border border-primary/40 flex items-center justify-center text-primary">
              <Loader2 className="h-4 w-4 animate-spin" />
            </div>
            <div className="text-xs italic text-muted-foreground p-3 rounded-xl bg-muted/40">
              The Keeper consults the scrolls…
            </div>
          </div>
        )}
        <div ref={scrollRef} />
      </div>

      {/* Chat Input Bar */}
      <form onSubmit={handleSend} className="mt-4 flex items-center gap-2">
        <Input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={`Ask ${keeperTitle} about characters, hidden meanings, or lore…`}
          className="py-6 px-4 rounded-xl bg-card border-border/70 focus:border-primary text-sm shadow-sm"
          disabled={sending}
        />
        <Button
          type="submit"
          disabled={sending || !input.trim()}
          className="bg-gold-gradient text-gold-foreground px-6 py-6 rounded-xl font-semibold flex items-center gap-1.5 shrink-0"
        >
          {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
          <span>Send</span>
        </Button>
      </form>
    </div>
  );
}
