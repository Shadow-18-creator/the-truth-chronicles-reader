import { useState, useEffect, useRef } from "react";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { toast } from "sonner";
import {
  Bot,
  Send,
  Loader2,
  Sparkles,
  AlertCircle,
  KeyRound,
  RotateCcw,
  MessagesSquare,
} from "lucide-react";
import {
  chatWithCharacter,
  getAvailableCharacters,
  type CompiledCharacter,
} from "@/lib/character.functions";
import { useServerFn } from "@tanstack/react-start";
import { Link } from "@tanstack/react-router";
import { useAuth } from "@/lib/auth-context";

interface Msg {
  role: "user" | "character";
  content: string;
  timestamp: string;
  isNotFound?: boolean;
}

export function CharacterChatWidget({
  defaultCharacterId,
  roomSlug,
}: {
  defaultCharacterId?: string;
  roomSlug?: string;
}) {
  const { isAdmin } = useAuth();
  const getCharsFn = useServerFn(getAvailableCharacters);
  const chatFn = useServerFn(chatWithCharacter);

  const DAILY_LIMIT = 5;
  const [dailyUsage, setDailyUsage] = useState<number>(0);

  useEffect(() => {
    try {
      const today = new Date().toISOString().split("T")[0];
      const savedDate = localStorage.getItem("ttc_communion_date");
      if (savedDate !== today) {
        localStorage.setItem("ttc_communion_date", today);
        localStorage.setItem("ttc_communion_count", "0");
        setDailyUsage(0);
      } else {
        const count = parseInt(localStorage.getItem("ttc_communion_count") || "0", 10);
        setDailyUsage(count);
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  const remaining = isAdmin ? 999 : Math.max(0, DAILY_LIMIT - dailyUsage);
  const isQuotaExhausted = !isAdmin && remaining <= 0;

  const { data: availableCharacters } = useQuery({
    queryKey: ["available-characters", roomSlug],
    queryFn: () => getCharsFn({ data: { roomSlug } }),
  });

  const [selectedCharId, setSelectedCharId] = useState<string>(defaultCharacterId || "darius");
  const [messages, setMessages] = useState<Msg[]>([]);
  const [inputQuery, setInputQuery] = useState("");
  const [isSending, setIsSending] = useState(false);
  const [geminiApiKey, setGeminiApiKey] = useState("");
  const [showKeyOverride, setShowKeyOverride] = useState(false);

  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (defaultCharacterId) {
      setSelectedCharId(defaultCharacterId);
      setMessages([]);
    }
  }, [defaultCharacterId]);

  useEffect(() => {
    if (availableCharacters && availableCharacters.length > 0 && !selectedCharId) {
      setSelectedCharId(availableCharacters[0].character_id);
    }
  }, [availableCharacters, selectedCharId]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const activeCharRecord: CompiledCharacter | undefined = availableCharacters?.find(
    (c) => c.character_id.toLowerCase() === selectedCharId.toLowerCase(),
  );

  const activeCharName = activeCharRecord?.character_name || selectedCharId;

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    const query = inputQuery.trim();
    const charId = selectedCharId.trim().toLowerCase();

    if (!query || isSending) return;
    if (isQuotaExhausted) {
      toast.error(
        "Daily limit reached (5/5 requests). Your communion energy replenishes tomorrow!",
      );
      return;
    }
    if (!charId) {
      toast.error("Please select a character.");
      return;
    }

    const timestamp = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    const userMsg: Msg = { role: "user", content: query, timestamp };
    const nextList = [...messages, userMsg];

    setMessages(nextList);
    setInputQuery("");
    setIsSending(true);

    try {
      const res = await chatFn({
        data: {
          character_id: charId,
          user_query: query,
          gemini_api_key: geminiApiKey.trim() || undefined,
          roomSlug,
        },
      });

      const replyTimestamp = new Date().toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit",
      });

      if (res.rateLimited) {
        toast.error(res.error || "Daily limit reached (5/5).");
        setMessages((prev) => [
          ...prev,
          {
            role: "character",
            content: res.error || "Daily limit reached.",
            timestamp: replyTimestamp,
          },
        ]);
        return;
      }

      if (res.notFound) {
        setMessages((prev) => [
          ...prev,
          {
            role: "character",
            content: res.reply,
            timestamp: replyTimestamp,
            isNotFound: true,
          },
        ]);
        return;
      }

      if (!isAdmin) {
        const nextCount = dailyUsage + 1;
        setDailyUsage(nextCount);
        try {
          localStorage.setItem("ttc_communion_count", String(nextCount));
        } catch {
          // ignore
        }
      }

      setMessages((prev) => [
        ...prev,
        { role: "character", content: res.reply, timestamp: replyTimestamp },
      ]);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Could not reach character.";
      toast.error(msg);
      setMessages((prev) => [
        ...prev,
        {
          role: "character",
          content: msg,
          timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
        },
      ]);
    } finally {
      setIsSending(false);
    }
  };

  return (
    <div className="rounded-2xl border border-border/60 bg-card/50 backdrop-blur-md overflow-hidden flex flex-col shadow-xl">
      <div className="px-4 py-3 border-b border-border/40 bg-card/80 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="h-9 w-9 rounded-full bg-primary/15 border border-primary/40 flex items-center justify-center text-primary">
            <Bot className="h-4 w-4" />
          </div>
          <div>
            <Select
              value={selectedCharId}
              onValueChange={(v) => {
                setSelectedCharId(v);
                setMessages([]);
              }}
            >
              <SelectTrigger className="h-8 text-xs font-display bg-background/60 border-border/50 min-w-[210px]">
                <SelectValue placeholder="Choose character" />
              </SelectTrigger>
              <SelectContent>
                {(availableCharacters ?? []).map((c) => (
                  <SelectItem key={c.character_id} value={c.character_id} className="text-xs">
                    {c.character_name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          {!isAdmin && (
            <span className="px-2.5 py-1 rounded-full bg-muted/50 border border-border/40">
              {remaining}/{DAILY_LIMIT} daily
            </span>
          )}
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => setMessages([])}
            className="h-7 px-2 text-xs"
            title="Clear conversation"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </Button>
        </div>
      </div>

      <div className="p-4 sm:p-6 min-h-[380px] max-h-[480px] overflow-y-auto space-y-4 flex-1">
        {messages.length === 0 && (
          <div className="py-16 text-center text-muted-foreground space-y-2">
            <MessagesSquare className="h-8 w-8 text-primary/60 mx-auto" />
            <p className="font-display text-lg text-foreground">{activeCharName}</p>
            {activeCharRecord?.event_context && (
              <p className="text-xs font-body italic max-w-md mx-auto">
                {activeCharRecord.event_context}
              </p>
            )}
            <p className="text-xs pt-2">Ask a question to begin communion.</p>
          </div>
        )}

        {messages.map((m, idx) => {
          const isUser = m.role === "user";
          return (
            <div
              key={idx}
              className={`flex flex-col max-w-[85%] ${isUser ? "ml-auto items-end" : "mr-auto items-start"}`}
            >
              <div className="mb-1 text-[11px] font-sans text-muted-foreground">
                {isUser ? `Seeker • ${m.timestamp}` : `${activeCharName} • ${m.timestamp}`}
              </div>

              {m.isNotFound ? (
                <div className="rounded-2xl px-4 py-3 bg-amber-500/10 border border-amber-500/30 text-amber-200 text-sm space-y-2">
                  <div className="flex items-start gap-2">
                    <AlertCircle className="h-4 w-4 text-amber-400 shrink-0 mt-0.5" />
                    <div>
                      <p className="font-semibold text-amber-300">Persona Uncompiled</p>
                      <p className="text-xs text-amber-200/90 leading-relaxed mt-1">{m.content}</p>
                    </div>
                  </div>
                  {isAdmin && (
                    <div className="pt-2 border-t border-amber-500/20 flex justify-end">
                      <Button asChild size="sm" variant="outline" className="h-7 text-xs">
                        <Link
                          to={roomSlug ? "/sanctuary/$roomSlug/admin" : "/admin"}
                          params={roomSlug ? { roomSlug } : undefined}
                        >
                          Open Scriptorium →
                        </Link>
                      </Button>
                    </div>
                  )}
                </div>
              ) : (
                <div
                  className={`rounded-2xl px-4 py-3 text-sm leading-relaxed shadow-md ${
                    isUser
                      ? "bg-primary text-primary-foreground font-sans rounded-tr-none"
                      : "bg-muted/60 border border-border/50 text-foreground font-body rounded-tl-none whitespace-pre-wrap"
                  }`}
                >
                  {m.content}
                </div>
              )}
            </div>
          );
        })}

        {isSending && (
          <div className="flex items-center gap-2 text-muted-foreground text-xs italic font-sans p-2">
            <Loader2 className="h-3.5 w-3.5 animate-spin text-primary" />
            <span>{activeCharName} is formulating their thought…</span>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {showKeyOverride && (
        <div className="px-4 py-2 border-t border-border/40 bg-muted/40 flex items-center gap-2 text-xs">
          <KeyRound className="h-3.5 w-3.5 text-primary shrink-0" />
          <Input
            type="password"
            placeholder="Personal Gemini API key override (optional)..."
            value={geminiApiKey}
            onChange={(e) => setGeminiApiKey(e.target.value)}
            className="h-7 text-xs bg-input/40 border-border/40 font-mono"
          />
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => setShowKeyOverride(false)}
            className="h-7 px-2 text-[11px]"
          >
            Hide
          </Button>
        </div>
      )}

      {isQuotaExhausted && (
        <div className="px-4 py-2 bg-amber-500/10 border-t border-amber-500/20 text-amber-300 text-xs flex items-center justify-between font-sans">
          <span className="flex items-center gap-1.5">
            <Sparkles className="h-3.5 w-3.5 text-amber-400" />
            You have used all 5 character communions for today.
          </span>
          <span className="text-[11px] opacity-75">Resets daily</span>
        </div>
      )}

      <form
        onSubmit={handleSend}
        className="p-3 sm:p-4 border-t border-border/40 bg-card/90 flex items-center gap-2"
      >
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="h-10 w-10 p-0 text-muted-foreground hover:text-primary shrink-0"
          title="Toggle Gemini API Key Override"
          onClick={() => setShowKeyOverride(!showKeyOverride)}
        >
          <KeyRound className="h-4 w-4" />
        </Button>

        <Input
          placeholder={
            isQuotaExhausted
              ? "Daily communion limit reached (5/5)…"
              : `Speak with ${activeCharName}…`
          }
          value={inputQuery}
          onChange={(e) => setInputQuery(e.target.value)}
          disabled={isSending || isQuotaExhausted}
          className="flex-1 bg-input/40 border-border/40 font-body text-sm h-10 px-4"
        />

        <Button
          type="submit"
          disabled={isSending || !inputQuery.trim() || isQuotaExhausted}
          className="bg-gold-gradient text-gold-foreground h-10 px-4 font-semibold shadow-md shrink-0"
        >
          {isSending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
        </Button>
      </form>
    </div>
  );
}
