import { createFileRoute, Link, useParams } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { fetchRoomBySlug, fetchRoomChapters } from "@/lib/rooms";
import { useAuth } from "@/lib/auth-context";
import { getPublicWatcherConfig } from "@/lib/watcher.functions";
import { KEEPER_DAILY_LIMIT } from "@/lib/keeper";
import { VOICES, VOICE_PREF_KEY } from "@/lib/watcher-voices";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Eye, Send, Volume2, Loader2, Lock } from "lucide-react";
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
  const { user, session, loading: authLoading } = useAuth();
  const fetchPublicConfig = useServerFn(getPublicWatcherConfig);

  const { data: room } = useQuery({
    queryKey: ["sanctuary-room", roomSlug],
    queryFn: () => fetchRoomBySlug(roomSlug),
  });

  const { data: chapters = [] } = useQuery({
    queryKey: ["sanctuary-chapters", roomSlug],
    queryFn: () => fetchRoomChapters(roomSlug),
  });

  const { data: cfg } = useQuery({
    queryKey: ["watcher-config-public"],
    queryFn: () => fetchPublicConfig(),
  });

  const [messages, setMessages] = useState<ChatMsg[]>([]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [speakingIdx, setSpeakingIdx] = useState<number | null>(null);
  const [voicePref, setVoicePref] = useState("");
  const [remaining, setRemaining] = useState<number | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    try {
      const storedVoice = localStorage.getItem(VOICE_PREF_KEY);
      if (storedVoice) setVoicePref(storedVoice);
    } catch {
      // ignore
    }
  }, []);

  // Reset conversation and greet when entering or switching sanctuaries
  useEffect(() => {
    if (!room) return;
    const keeperName = room.slug === "chronicles-of-the-astral-veil" ? "The Astral Keeper" : "The Keeper";
    const greeting =
      room.slug === "chronicles-of-the-astral-veil"
        ? `Greetings, Seeker of the Astral Vault. I am ${keeperName}, watcher of the celestial threads for "${room.title}". What star-written questions do you bring to the observatory?`
        : `Greetings, Seeker. I am ${keeperName}, quiet guardian of the archives for "${room.title}". The veil has torn and the pages are open. What mysteries do you wish to remember?`;

    setMessages([{ role: "assistant", content: greeting }]);
    setInput("");
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
      setSpeakingIdx(null);
    }
  }, [room?.slug, room?.title]);

  useEffect(() => {
    scrollRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const activeVoice = voicePref || cfg?.voice_id || VOICES[0]?.id || "";

  const chooseVoice = (id: string) => {
    setVoicePref(id);
    try {
      localStorage.setItem(VOICE_PREF_KEY, id);
    } catch {
      // ignore
    }
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
      setSpeakingIdx(null);
    }
    toast.success("Keeper voice preference saved.");
  };

  const speak = async (idx: number, text: string) => {
    if (!activeVoice) {
      toast.error("No voice selected.");
      return;
    }
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
    }
    setSpeakingIdx(idx);

    const audio = new Audio();
    audio.setAttribute("playsinline", "true");
    audio.preload = "auto";
    audio.src = "data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA";
    try {
      await audio.play();
      audio.pause();
    } catch {
      // ignore prime errors
    }
    audioRef.current = audio;

    try {
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (session?.access_token) {
        headers["Authorization"] = `Bearer ${session.access_token}`;
      }
      const res = await fetch("/api/keeper/tts", {
        method: "POST",
        headers,
        body: JSON.stringify({
          text: text.slice(0, 2500),
          voiceId: activeVoice,
        }),
      });
      if (!res.ok) {
        toast.error((await res.text()) || "Voice synthesis failed.");
        setSpeakingIdx(null);
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      audio.onended = () => {
        setSpeakingIdx(null);
        URL.revokeObjectURL(url);
      };
      audio.onerror = () => {
        setSpeakingIdx(null);
        URL.revokeObjectURL(url);
        toast.error("Voice playback failed on this device.");
      };
      audio.src = url;
      audio.currentTime = 0;
      await audio.play();
    } catch {
      toast.error("Voice playback failed.");
      setSpeakingIdx(null);
    }
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = input.trim();
    if (!text || sending || !room) return;

    if (!session?.access_token) {
      toast.error("Sign in to awaken The Keeper.");
      return;
    }

    const next: ChatMsg[] = [...messages, { role: "user", content: text }];
    setMessages(next);
    setInput("");
    setSending(true);

    try {
      const res = await fetch("/api/keeper/chat", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({
          messages: next.slice(-16),
          roomSlug,
          roomTitle: room.title,
          roomChapters: chapters.map((c) => ({
            number: c.number,
            title: c.title,
            summary: c.summary ?? "",
          })),
        }),
      });

      if (res.ok) {
        const { reply, remaining: left } = await res.json();
        if (typeof left === "number") setRemaining(left);
        setMessages([...next, { role: "assistant", content: reply || "The silence of the sanctuary remains unbroken." }]);
      } else {
        const errMsg = await res.text();
        toast.error(errMsg || "The Keeper is silent.");
        setMessages(next);
      }
    } catch {
      toast.error("The veil wavered — try speaking again.");
      setMessages(next);
    } finally {
      setSending(false);
    }
  };

  if (!room) return null;

  if (!authLoading && !user) {
    return (
      <div className="container mx-auto max-w-lg px-4 py-20 text-center">
        <div className="inline-flex h-16 w-16 items-center justify-center rounded-full border border-primary/40 bg-primary/10 text-primary mb-5 glow-gold">
          <Eye className="h-8 w-8 animate-pulse" />
        </div>
        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full border border-primary/40 bg-primary/5 text-primary text-xs uppercase tracking-widest font-sans mb-3">
          <Lock className="h-3.5 w-3.5" />
          <span>Seeker Sign-In Required</span>
        </div>
        <h1 className="font-display text-3xl font-bold text-glow mb-3">The Keeper is Asleep</h1>
        <p className="font-body italic text-muted-foreground mb-6">
          Sign in to awaken The Keeper for {room.title} and keep your anti-spoiler reading progress synced.
        </p>
        <Button asChild className="bg-gold-gradient text-gold-foreground font-semibold px-6">
          <Link to="/auth" search={{ next: `/sanctuary/${roomSlug}/keeper` }}>Sign In to Awaken The Keeper</Link>
        </Button>
      </div>
    );
  }

  const keeperTitle = room.slug === "chronicles-of-the-astral-veil" ? "The Astral Keeper" : "The Keeper";

  return (
    <div className="container mx-auto px-3 sm:px-4 py-8 max-w-4xl">
      <div className="border-b border-border/40 pb-4 mb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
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
            Anti-spoiler companion grounded in {chapters.length} published chapters · {remaining ?? KEEPER_DAILY_LIMIT} of {KEEPER_DAILY_LIMIT} messages left today
          </p>
        </div>

        <div className="flex flex-col sm:items-end gap-1.5">
          <Select value={activeVoice} onValueChange={chooseVoice}>
            <SelectTrigger className="w-full sm:w-[210px] h-9 text-xs bg-input/40 border-border/40">
              <SelectValue placeholder="Choose voice…" />
            </SelectTrigger>
            <SelectContent>
              {VOICES.map((v) => (
                <SelectItem key={v.id} value={v.id} className="text-xs">
                  {v.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="rounded-xl border border-border/40 bg-card/50 min-h-[55dvh] flex flex-col overflow-hidden">
        <div className="flex-1 p-3 sm:p-6 space-y-4 overflow-y-auto max-h-[60dvh]">
          {messages.map((m, i) => (
            <div key={i} className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}>
              <div
                className={`max-w-[85%] rounded-xl px-4 py-3 font-body whitespace-pre-wrap ${
                  m.role === "user"
                    ? "bg-primary/15 text-foreground border border-primary/30"
                    : "bg-gold-gradient text-gold-foreground border border-primary/50 shadow-[0_0_20px_rgba(212,175,55,0.2)]"
                }`}
              >
                <div>{m.content}</div>
                {m.role === "assistant" && (
                  <button
                    type="button"
                    onClick={() => void speak(i, m.content)}
                    disabled={speakingIdx === i}
                    className="mt-2 inline-flex items-center gap-1.5 text-xs font-sans opacity-80 hover:opacity-100"
                    aria-label="Hear The Keeper"
                  >
                    {speakingIdx === i ? <Loader2 className="h-3 w-3 animate-spin" /> : <Volume2 className="h-3 w-3" />}
                    <span>{speakingIdx === i ? "Speaking…" : "Hear"}</span>
                  </button>
                )}
              </div>
            </div>
          ))}
          {sending && (
            <div className="flex justify-start">
              <div className="rounded-lg px-4 py-3 bg-card/60 border border-border/40 text-muted-foreground italic font-body">
                The Keeper stirs…
              </div>
            </div>
          )}
          <div ref={scrollRef} />
        </div>
        <form onSubmit={handleSend} className="flex gap-2 p-3 sm:p-4 border-t border-border/40 bg-card/80">
          <Input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={`Ask ${keeperTitle}…`}
            disabled={sending}
            className="bg-input/40 border-border/40 font-body"
          />
          <Button type="submit" disabled={sending || !input.trim()} className="bg-gold-gradient text-gold-foreground shrink-0">
            <Send className="h-4 w-4" />
            <span className="sr-only">Send</span>
          </Button>
        </form>
      </div>
    </div>
  );
}
