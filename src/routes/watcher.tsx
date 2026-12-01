import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { useAuth } from "@/lib/auth-context";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Eye, Send, Volume2, Loader2, KeyRound, X, Sparkles, Lock, BookOpen } from "lucide-react";
import { toast } from "sonner";
import { VOICES, VOICE_PREF_KEY } from "@/lib/watcher-voices";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { useServerFn } from "@tanstack/react-start";
import { getPublicWatcherConfig } from "@/lib/watcher.functions";
import { KEEPER_DAILY_LIMIT, KEEPER_NAME, isKeeperVisitorId } from "@/lib/keeper";

export const Route = createFileRoute("/watcher")({
  head: () => ({
    meta: [
      { title: "Talk to The Keeper — The Boy Who Saw The Truth" },
      { name: "description", content: "Speak with The Keeper, guardian of the published chapters. Ask questions and hear its voice." },
      { property: "og:title", content: "Talk to The Keeper — The Boy Who Saw The Truth" },
      { property: "og:description", content: "Speak with The Keeper, guardian of the published chapters." },
      { property: "og:url", content: "https://the-truth-chronicles-reader.lovable.app/watcher" },
    ],
    links: [{ rel: "canonical", href: "https://the-truth-chronicles-reader.lovable.app/watcher" }],
  }),
  component: WatcherPage,
});

type Msg = { role: "user" | "assistant"; content: string };

const AI_KEY_KEY = "watcher-ai-key";
const AI_PROVIDER_KEY = "watcher-ai-provider";
const ELEVEN_KEY_KEY = "watcher-elevenlabs-key";
const KEEPER_VISITOR_KEY = "keeper-visitor-id";

function getKeeperVisitorId() {
  try {
    const existing = localStorage.getItem(KEEPER_VISITOR_KEY);
    if (isKeeperVisitorId(existing)) return existing;
    const visitorId = crypto.randomUUID();
    localStorage.setItem(KEEPER_VISITOR_KEY, visitorId);
    return visitorId;
  } catch {
    return crypto.randomUUID();
  }
}

function WatcherPage() {
  const { user, session, loading: authLoading } = useAuth();
  const fetchPublicConfig = useServerFn(getPublicWatcherConfig);
  const { data: cfg } = useQuery({
    queryKey: ["watcher-config-public"],
    queryFn: () => fetchPublicConfig(),
  });

  const { data: readerProgress } = useQuery({
    queryKey: ["reader-progress", user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data } = await supabase
        .from("reader_progress")
        .select("highest_unlocked_chapter")
        .eq("user_id", user!.id)
        .maybeSingle();
      return data;
    },
  });

  const highestUnlocked = readerProgress?.highest_unlocked_chapter ?? 1;

  const [messages, setMessages] = useState<Msg[]>([]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [speakingId, setSpeakingId] = useState<number | null>(null);
  const [voicePref, setVoicePref] = useState<string>("");
  const [aiKey, setAiKey] = useState<string>("");
  const [aiProvider, setAiProvider] = useState<"openai" | "gemini">("openai");
  const [elevenKey, setElevenKey] = useState<string>("");
  const [keysOpen, setKeysOpen] = useState(false);
  const [remaining, setRemaining] = useState<number | null>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => { endRef.current?.scrollIntoView({ behavior: "smooth" }); }, [messages]);

  useEffect(() => {
    const storedVoice = localStorage.getItem(VOICE_PREF_KEY);
    if (storedVoice) setVoicePref(storedVoice);
    const storedAiKey = localStorage.getItem(AI_KEY_KEY);
    if (storedAiKey) setAiKey(storedAiKey);
    const storedProvider = localStorage.getItem(AI_PROVIDER_KEY) as "openai" | "gemini" | null;
    if (storedProvider) setAiProvider(storedProvider);
    const storedEleven = localStorage.getItem(ELEVEN_KEY_KEY);
    if (storedEleven) setElevenKey(storedEleven);
  }, []);

  const activeVoice = voicePref || cfg?.voice_id || "";
  const usingOwnKey = Boolean(aiKey.trim());

  const chooseVoice = (id: string) => {
    setVoicePref(id);
    localStorage.setItem(VOICE_PREF_KEY, id);
    if (audioRef.current) { audioRef.current.pause(); audioRef.current = null; setSpeakingId(null); }
    toast.success("Voice preference saved.");
  };

  const saveKeys = () => {
    if (aiKey.trim()) {
      localStorage.setItem(AI_KEY_KEY, aiKey.trim());
      localStorage.setItem(AI_PROVIDER_KEY, aiProvider);
    } else {
      localStorage.removeItem(AI_KEY_KEY);
      localStorage.removeItem(AI_PROVIDER_KEY);
    }
    if (elevenKey.trim()) {
      localStorage.setItem(ELEVEN_KEY_KEY, elevenKey.trim());
    } else {
      localStorage.removeItem(ELEVEN_KEY_KEY);
    }
    setKeysOpen(false);
    toast.success(usingOwnKey ? "Your keys saved — The Keeper will use them for your sessions." : "Site keys restored.");
  };

  const clearKeys = () => {
    setAiKey("");
    setElevenKey("");
    localStorage.removeItem(AI_KEY_KEY);
    localStorage.removeItem(AI_PROVIDER_KEY);
    localStorage.removeItem(ELEVEN_KEY_KEY);
    setKeysOpen(false);
    toast.success("Your keys cleared — using the site's shared keys.");
  };

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = input.trim();
    if (!text || sending) return;
    setInput("");
    const next: Msg[] = [...messages, { role: "user", content: text }];
    setMessages(next);
    setSending(true);
    try {
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (session?.access_token) {
        headers["Authorization"] = `Bearer ${session.access_token}`;
      }
      const res = await fetch("/api/keeper/chat", {
        method: "POST",
        headers,
        body: JSON.stringify({
          messages: next.slice(-20),
        }),
      });
      if (!res.ok) {
        const err = await res.text();
        toast.error(err || "The Keeper is silent.");
        setMessages(next);
        return;
      }
      const { reply, remaining: left } = await res.json();
      if (typeof left === "number") setRemaining(left);
      setMessages([...next, { role: "assistant", content: reply || "…" }]);
    } catch {
      toast.error("The veil is torn — try again.");
    } finally {
      setSending(false);
    }
  };

  const speak = async (idx: number, text: string) => {
    if (!activeVoice) { toast.error("The Keeper has no voice yet."); return; }
    if (audioRef.current) { audioRef.current.pause(); audioRef.current = null; }
    setSpeakingId(idx);

    // Pre-create and prime Audio element synchronously on tap for mobile browser autoplay policies
    const audio = new Audio();
    audio.setAttribute("playsinline", "true");
    audio.preload = "auto";
    audio.src = "data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA";
    try {
      await audio.play();
      audio.pause();
    } catch {
      // Ignore if priming fails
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
          text,
          voiceId: activeVoice,
          ...(elevenKey.trim() ? { elevenLabsKey: elevenKey.trim() } : {}),
        }),
      });
      if (!res.ok) {
        toast.error((await res.text()) || "Voice failed.");
        setSpeakingId(null);
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      audio.onended = () => {
        setSpeakingId(null);
        URL.revokeObjectURL(url);
      };
      audio.onerror = () => {
        setSpeakingId(null);
        URL.revokeObjectURL(url);
        toast.error("Voice playback failed on this device.");
      };
      audio.src = url;
      audio.currentTime = 0;
      await audio.play();
    } catch {
      toast.error("Voice failed.");
      setSpeakingId(null);
    }
  };

  const name = KEEPER_NAME;

  if (!authLoading && !user) {
    return (
      <div className="container mx-auto max-w-lg px-4 py-24 text-center">
        <div className="inline-flex h-20 w-20 items-center justify-center rounded-full border border-primary/40 bg-primary/10 text-primary mb-6 glow-gold">
          <Eye className="h-10 w-10 animate-pulse" />
        </div>
        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full border border-primary/40 bg-primary/5 text-primary text-xs uppercase tracking-widest font-sans mb-4">
          <Lock className="h-3.5 w-3.5" />
          <span>Seeker Authentication Required</span>
        </div>
        <h1 className="font-display text-4xl font-bold text-glow mb-4">
          The Keeper is Asleep
        </h1>
        <p className="font-body text-lg italic text-muted-foreground mb-8 leading-relaxed max-w-md mx-auto">
          "The Keeper speaks only with recorded Seekers, tuning its memory to your personal reading journey so that no future spoilers pierce the veil."
        </p>
        <div className="flex flex-col sm:flex-row gap-3 justify-center">
          <Button asChild size="lg" className="bg-gold-gradient text-gold-foreground font-semibold px-8 shadow-lg">
            <Link to="/auth">Sign In to Awaken The Keeper</Link>
          </Button>
          <Button asChild size="lg" variant="outline" className="border-border hover:bg-card">
            <Link to="/chapters">Browse Chapters as Guest</Link>
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="container mx-auto px-4 py-12 max-w-3xl">
      <header className="text-center mb-8">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full border border-primary/40 bg-primary/5 text-xs text-primary font-sans mb-3">
          <Sparkles className="h-3.5 w-3.5" />
          <span>Anti-Spoiler Active &bull; Attuned through Chapter {highestUnlocked}</span>
          <Link to="/chapters" className="underline opacity-80 hover:opacity-100 ml-1">
            Read next chapter →
          </Link>
        </div>
        <p className="text-primary text-xs font-sans tracking-[0.3em] uppercase mb-3">Beyond the Veil</p>
        <div className="flex flex-col items-center gap-4">
          {cfg?.avatar_url ? (
            <img src={cfg.avatar_url} alt={name} className="h-28 w-28 rounded-full object-cover border-2 border-primary/40 shadow-[0_0_40px_rgba(212,175,55,0.35)]" />
          ) : (
            <div className="h-28 w-28 rounded-full bg-gold-gradient/10 border-2 border-primary/40 flex items-center justify-center shadow-[0_0_40px_rgba(212,175,55,0.35)]">
              <Eye className="h-12 w-12 text-primary" />
            </div>
          )}
          <h1 className="font-display text-3xl sm:text-5xl text-glow">{name}</h1>
          <p className="text-muted-foreground italic font-body">Guardian of the published pages.</p>
          <p className="text-xs text-muted-foreground font-sans">{remaining ?? KEEPER_DAILY_LIMIT} of {KEEPER_DAILY_LIMIT} messages left today</p>
          <div className="flex flex-col items-center gap-1 mt-2 w-full">
            <label htmlFor="watcher-voice" className="text-xs font-sans tracking-[0.2em] uppercase text-muted-foreground">
              Choose The Keeper's voice
            </label>
            <Select value={activeVoice} onValueChange={chooseVoice}>
              <SelectTrigger id="watcher-voice" className="w-full max-w-[260px] bg-input/40 border-border/40 font-body">
                <SelectValue placeholder="Default voice" />
              </SelectTrigger>
              <SelectContent>
                {VOICES.map((v) => (
                  <SelectItem key={v.id} value={v.id}>{v.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <p className="text-[11px] text-muted-foreground/70 font-body">Saved on this device — only you hear this choice.</p>
          </div>

          <div className="flex items-center gap-3 mt-2">
            <Dialog open={keysOpen} onOpenChange={setKeysOpen}>
              <DialogTrigger asChild>
                <Button variant="outline" size="sm" className="border-primary/40 text-primary font-sans">
                  <KeyRound className="h-4 w-4 mr-2" />
                  Use my own voice key
                </Button>
              </DialogTrigger>
              <DialogContent className="bg-card border-border/40">
                <DialogHeader>
                  <DialogTitle className="font-display">Use your own voice key</DialogTitle>
                  <DialogDescription className="font-body text-muted-foreground">
                    Enter your own ElevenLabs key to hear The Keeper with your credits. It stays in this browser only.
                  </DialogDescription>
                </DialogHeader>
                <div className="space-y-4 py-2">
                  <div className="space-y-2">
                    <Label htmlFor="eleven-key" className="font-sans text-xs uppercase tracking-widest">ElevenLabs key</Label>
                    <Input
                      id="eleven-key"
                      type="password"
                      value={elevenKey}
                      onChange={(e) => setElevenKey(e.target.value)}
                      placeholder="ElevenLabs API key"
                      className="bg-input/40 border-border/40 font-body"
                    />
                    <p className="text-[11px] text-muted-foreground/70 font-body">Leave blank to use the site's shared ElevenLabs key.</p>
                  </div>
                  <div className="flex gap-2 pt-2">
                    <Button onClick={saveKeys} className="bg-gold-gradient text-gold-foreground font-sans">Save keys</Button>
                    <Button onClick={clearKeys} variant="outline" className="border-border/40 font-sans">Clear</Button>
                  </div>
                </div>
              </DialogContent>
            </Dialog>
            {elevenKey.trim() && (
              <Badge variant="outline" className="border-primary/40 text-primary font-sans">
                <Volume2 className="h-3 w-3 mr-1" />
                Using your voice key
              </Badge>
            )}
          </div>
        </div>
      </header>

      <div className="rounded-xl border border-border/40 bg-card/50 min-h-[50dvh] flex flex-col">
        <div className="flex-1 p-3 sm:p-6 space-y-4 overflow-y-auto max-h-[60dvh]">
          {messages.length === 0 && (
            <p className="text-center text-muted-foreground italic py-16">Ask The Keeper a question about the tale…</p>
          )}
          {messages.map((m, i) => (
            <div key={i} className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}>
              <div className={`max-w-[85%] rounded-lg px-4 py-3 font-body whitespace-pre-wrap ${
                m.role === "user"
                  ? "bg-primary/15 text-foreground border border-primary/30"
                  : "bg-gold-gradient text-gold-foreground border border-primary/50 shadow-[0_0_20px_rgba(212,175,55,0.2)]"
              }`}>
                {m.content}
                {m.role === "assistant" && (
                  <button
                    onClick={() => speak(i, m.content)}
                    disabled={speakingId === i}
                    className="mt-2 flex items-center gap-1 text-xs opacity-70 hover:opacity-100"
                    aria-label="Hear The Keeper"
                  >
                    {speakingId === i ? <Loader2 className="h-3 w-3 animate-spin" /> : <Volume2 className="h-3 w-3" />}
                    <span>Hear</span>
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
          <div ref={endRef} />
        </div>
        <form onSubmit={send} className="flex gap-2 p-4 border-t border-border/40">
          <Input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask The Keeper…"
            aria-label="Question for The Keeper"
            disabled={sending}
            className="bg-input/40 border-border/40 font-body"
          />
          <Button type="submit" disabled={sending || !input.trim()} className="bg-gold-gradient text-gold-foreground">
            <Send className="h-4 w-4" />
            <span className="sr-only">Send</span>
          </Button>
        </form>
      </div>
    </div>
  );
}
