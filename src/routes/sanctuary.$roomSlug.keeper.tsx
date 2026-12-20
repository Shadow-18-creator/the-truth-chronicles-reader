import { createFileRoute, useParams } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { fetchRoomBySlug } from "@/lib/rooms";
import { getRoomChapters } from "@/lib/room-data.functions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Eye, Send, Loader2, Bot, User, Volume2, Square } from "lucide-react";
import { useState, useRef, useEffect } from "react";
import { toast } from "sonner";
import { VOICES } from "@/lib/watcher-voices";
import { useTtsPlayer } from "@/hooks/use-tts-player";
import { supabase } from "@/integrations/supabase/client";
import {
  ensureKeeperProgressToken,
  formatReadingDuration,
  getOrCreateKeeperVisitorId,
  rememberKeeperProgressToken,
  type ReaderActivitySummary,
} from "@/lib/keeper-progress";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export const Route = createFileRoute("/sanctuary/$roomSlug/keeper")({
  component: SanctuaryKeeperPage,
});

type ChatMsg = {
  role: "user" | "assistant";
  content: string;
};

function SanctuaryKeeperPage() {
  const { roomSlug } = useParams({ from: "/sanctuary/$roomSlug/keeper" });
  const fetchChapters = useServerFn(getRoomChapters);

  const { data: room } = useQuery({
    queryKey: ["sanctuary-room", roomSlug],
    queryFn: () => fetchRoomBySlug(roomSlug),
  });

  const { data: chapters = [] } = useQuery({
    queryKey: ["sanctuary-chapters", roomSlug],
    queryFn: () => fetchChapters({ data: { roomSlug } }),
  });

  const { data: activity } = useQuery<ReaderActivitySummary>({
    queryKey: ["keeper-reader-activity", roomSlug],
    queryFn: async () => {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      const progressToken = await ensureKeeperProgressToken(roomSlug, session?.access_token);
      const headers: Record<string, string> = {};
      if (progressToken) headers["x-keeper-progress-token"] = progressToken;
      if (session?.access_token) headers["Authorization"] = `Bearer ${session.access_token}`;
      const res = await fetch(`/api/keeper/progress?roomSlug=${encodeURIComponent(roomSlug)}`, {
        headers,
      });
      if (!res.ok) {
        return {
          completedChapters: [],
          totalReadingSeconds: 0,
          totalScrollIntervals: 0,
          chapters: [],
        };
      }
      const payload = (await res.json()) as ReaderActivitySummary & { progressToken?: unknown };
      rememberKeeperProgressToken(payload.progressToken);
      return payload;
    },
  });

  const [messages, setMessages] = useState<ChatMsg[]>([]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [voiceId, setVoiceId] = useState(VOICES[0]?.id ?? "onwK4e9ZLuTAKqWW03F9");
  const tts = useTtsPlayer("/api/keeper/tts");
  const scrollRef = useRef<HTMLDivElement>(null);

  // Default welcome message when entering this room's Keeper
  useEffect(() => {
    if (room && messages.length === 0) {
      setMessages([
        {
          role: "assistant",
          content: `Greetings, Seeker. I am the Keeper of "${room.title}". What would you like to ask about its published pages?`,
        },
      ]);
    }
  }, [room, messages.length]);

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
      const visitorId = getOrCreateKeeperVisitorId();
      const {
        data: { session },
      } = await supabase.auth.getSession();
      const progressToken = await ensureKeeperProgressToken(roomSlug, session?.access_token);
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (visitorId) headers["x-keeper-visitor"] = visitorId;
      if (progressToken) headers["x-keeper-progress-token"] = progressToken;
      if (session?.access_token) headers["Authorization"] = `Bearer ${session.access_token}`;

      const res = await fetch("/api/keeper/chat", {
        method: "POST",
        headers,
        body: JSON.stringify({
          roomSlug,
          messages: next.slice(-10),
        }),
      });

      if (res.ok) {
        const { reply } = await res.json();
        setMessages([
          ...next,
          { role: "assistant", content: reply || "The silence of the sanctuary remains unbroken." },
        ]);
      } else {
        const detail = (await res.text()).trim();
        const message = detail || "The Keeper is currently unavailable.";
        toast.error(message);
        setMessages([...next, { role: "assistant", content: message }]);
      }
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "The Keeper is currently unavailable.";
      toast.error(message);
      setMessages([...next, { role: "assistant", content: message }]);
    } finally {
      setSending(false);
    }
  };

  if (!room) return null;

  const keeperTitle = "The Keeper";

  return (
    <div className="container mx-auto px-4 py-8 max-w-4xl">
      <div className="border-b border-border/40 pb-4 mb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Badge variant="outline" className="text-xs text-primary border-primary/40">
              {room.title}
            </Badge>
            <span className="text-xs text-emerald-400 font-sans flex items-center gap-1">
              <span className="h-2 w-2 rounded-full bg-emerald-400 inline-block animate-ping" />{" "}
              Listening
            </span>
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-glow mt-1 flex items-center gap-2.5">
            <Eye className="h-6 w-6 text-primary" />
            {keeperTitle}
          </h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            Grounded strictly in published lore from {room.title}. Ask questions or discuss
            chapters.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Select value={voiceId} onValueChange={setVoiceId}>
            <SelectTrigger className="w-[190px] h-8 text-xs bg-muted/40 border-border/40">
              <Volume2 className="h-3.5 w-3.5 mr-1.5 text-primary shrink-0" />
              <SelectValue placeholder="Keeper Voice" />
            </SelectTrigger>
            <SelectContent>
              {VOICES.map((v) => (
                <SelectItem key={v.id} value={v.id} className="text-xs">
                  {v.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <div className="text-xs text-muted-foreground bg-muted/40 px-3 py-1.5 rounded-lg border border-border/40">
            Your Keeper Memory:{" "}
            <strong className="text-foreground">
              {activity?.completedChapters.length ?? 0}/{chapters.length} chapters
            </strong>
            {" · "}
            <span>{formatReadingDuration(activity?.totalReadingSeconds ?? 0)} read</span>
            {" · "}
            <span>{activity?.totalScrollIntervals ?? 0} checkpoints</span>
          </div>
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
              <p className="whitespace-pre-wrap">{m.content}</p>
              {m.role === "assistant" && (
                <div className="mt-2 pt-2 border-t border-border/30 flex justify-end">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() =>
                      void tts.play(idx, { roomSlug, text: m.content.slice(0, 2500), voiceId })
                    }
                    disabled={tts.loadingKey === idx}
                    className="h-7 px-2 text-xs text-muted-foreground hover:text-primary"
                  >
                    {tts.loadingKey === idx ? (
                      <>
                        <Loader2 className="h-3 w-3 mr-1 animate-spin" /> Generating voice…
                      </>
                    ) : tts.speakingKey === idx ? (
                      <>
                        <Square className="h-3 w-3 mr-1 text-primary" /> Stop
                      </>
                    ) : (
                      <>
                        <Volume2 className="h-3 w-3 mr-1" /> Listen
                      </>
                    )}
                  </Button>
                </div>
              )}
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
