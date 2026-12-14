import { createFileRoute, Link, useParams } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useRef, useState } from "react";
import { format } from "date-fns";
import { toast } from "sonner";
import { Send, Heart, Trash2, Ban, ChevronUp, Crown } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth-context";
import { fetchRoomBySlug } from "@/lib/rooms";
import {
  deleteChatMessage,
  ensureSanctuaryAuthorHall,
  sendChatMessage,
  toggleMessageLike,
  toggleUserBlock,
} from "@/lib/chat.functions";
import { SeekerAvatar } from "@/components/SeekerAvatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export const Route = createFileRoute("/sanctuary/$roomSlug/halls")({
  component: SanctuaryAuthorHallPage,
});

type ChatMessageRow = {
  id: string;
  body: string;
  user_id: string;
  created_at: string;
  profiles?: {
    username: string | null;
    display_name: string | null;
    avatar_url: string | null;
    avatar_style: string | null;
  } | null;
};

function getErrorMessage(err: unknown, fallback: string): string {
  return err instanceof Error ? err.message : fallback;
}

const PAGE_SIZE = 50;

function SanctuaryAuthorHallPage() {
  const { roomSlug } = useParams({ from: "/sanctuary/$roomSlug/halls" });
  const { user, isAdmin } = useAuth();
  const qc = useQueryClient();
  const [text, setText] = useState("");
  const [pageCount, setPageCount] = useState(1);
  const endRef = useRef<HTMLDivElement>(null);

  const ensureHallFn = useServerFn(ensureSanctuaryAuthorHall);
  const sendMsg = useServerFn(sendChatMessage);
  const toggleLikeFn = useServerFn(toggleMessageLike);
  const deleteMsgFn = useServerFn(deleteChatMessage);
  const toggleBlockFn = useServerFn(toggleUserBlock);

  const { data: sanctuary } = useQuery({
    queryKey: ["sanctuary-room", roomSlug],
    queryFn: () => fetchRoomBySlug(roomSlug),
  });

  const { data: chatRoom, isLoading: loadingHall } = useQuery({
    queryKey: ["sanctuary-author-hall", roomSlug],
    enabled: !!user && !!sanctuary,
    queryFn: () =>
      ensureHallFn({
        data: { roomSlug, roomTitle: sanctuary?.title },
      }),
  });

  const { data: messages } = useQuery({
    queryKey: ["messages", chatRoom?.id, pageCount],
    enabled: !!chatRoom,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("chat_messages")
        .select(
          "id, body, user_id, created_at, profiles:user_id(username, display_name, avatar_url, avatar_style)",
        )
        .eq("room_id", chatRoom!.id)
        .order("created_at", { ascending: false })
        .limit(pageCount * PAGE_SIZE);
      if (error) throw error;
      return (data ?? []).reverse();
    },
  });

  const totalLoaded = messages?.length ?? 0;
  const hasMore = chatRoom ? totalLoaded >= pageCount * PAGE_SIZE : false;

  const { data: admins } = useQuery({
    queryKey: ["admin-ids"],
    enabled: !!user,
    queryFn: async () => {
      const { data } = await supabase.from("user_roles").select("user_id").eq("role", "admin");
      return new Set((data ?? []).map((r: { user_id: string }) => r.user_id));
    },
  });

  const { data: blockedSet } = useQuery({
    queryKey: ["blocked-users", isAdmin],
    enabled: !!isAdmin,
    queryFn: async () => {
      const { data } = await (
        supabase as unknown as {
          from: (t: "blocked_users") => {
            select: (cols: string) => Promise<{ data: Array<{ user_id: string }> | null }>;
          };
        }
      )
        .from("blocked_users")
        .select("user_id");
      return new Set((data ?? []).map((r) => r.user_id));
    },
  });

  const messageIds = (messages ?? []).map((m: ChatMessageRow) => m.id);

  const { data: likes } = useQuery({
    queryKey: ["message-likes", chatRoom?.id, messageIds.join(",")],
    enabled: messageIds.length > 0,
    queryFn: async () => {
      const { data } = await supabase
        .from("message_likes")
        .select("message_id, liker_id")
        .in("message_id", messageIds);
      return data ?? [];
    },
  });

  const likeCounts = new Map<string, number>();
  const likedByMe = new Set<string>();
  for (const l of likes ?? []) {
    likeCounts.set(l.message_id, (likeCounts.get(l.message_id) ?? 0) + 1);
    if (user && l.liker_id === user.id) likedByMe.add(l.message_id);
  }

  useEffect(() => {
    if (!chatRoom) return;
    const ch = supabase
      .channel(`sanctuary-hall-${chatRoom.id}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "chat_messages",
          filter: `room_id=eq.${chatRoom.id}`,
        },
        () => {
          qc.invalidateQueries({ queryKey: ["messages", chatRoom.id] });
        },
      )
      .on("postgres_changes", { event: "*", schema: "public", table: "message_likes" }, () => {
        qc.invalidateQueries({ queryKey: ["message-likes", chatRoom.id] });
      })
      .subscribe();
    return () => {
      supabase.removeChannel(ch);
    };
  }, [chatRoom, qc]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      toast.error("Sign in to chat.");
      return;
    }
    if (!text.trim() || !chatRoom) return;
    const body = text.trim();
    setText("");
    try {
      await sendMsg({ data: { roomId: chatRoom.id, body } });
    } catch (err: unknown) {
      toast.error(getErrorMessage(err, "Could not send message."));
    }
  };

  const toggleLike = async (m: ChatMessageRow) => {
    if (!user) {
      toast.error("Sign in to give a like.");
      return;
    }
    if (m.user_id === user.id) {
      toast.error("You can't like your own message.");
      return;
    }
    try {
      await toggleLikeFn({
        data: { messageId: m.id, recipientId: m.user_id, liked: likedByMe.has(m.id) },
      });
      qc.invalidateQueries({ queryKey: ["message-likes", chatRoom?.id] });
    } catch (err: unknown) {
      toast.error(getErrorMessage(err, "Could not like message."));
    }
  };

  const deleteMessage = async (id: string) => {
    if (!confirm("Delete this message?")) return;
    try {
      await deleteMsgFn({ data: { messageId: id } });
      qc.invalidateQueries({ queryKey: ["messages", chatRoom?.id] });
    } catch (err: unknown) {
      toast.error(getErrorMessage(err, "Could not delete message."));
    }
  };

  const toggleBlock = async (targetUserId: string) => {
    if (!user || !isAdmin) return;
    if (!confirm(blockedSet?.has(targetUserId) ? "Unblock this user?" : "Block this user?")) return;
    try {
      await toggleBlockFn({
        data: { targetUserId, blocked: blockedSet?.has(targetUserId) ?? false },
      });
      qc.invalidateQueries({ queryKey: ["blocked-users"] });
    } catch (err: unknown) {
      toast.error(getErrorMessage(err, "Could not update block."));
    }
  };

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
      <div className="rounded-2xl border border-border/50 bg-card/50 backdrop-blur-md overflow-hidden flex flex-col h-[72vh] shadow-xl">
        <header className="px-6 py-4 border-b border-border/40 flex items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <Crown className="h-4 w-4 text-primary" />
              <h1 className="font-display text-xl sm:text-2xl font-bold">
                {chatRoom?.name || `${sanctuary.title} — Author Room`}
              </h1>
            </div>
            <p className="text-xs text-muted-foreground font-body italic mt-0.5">
              Sanctuary-exclusive Author Chat Room for {sanctuary.title}
            </p>
          </div>
          <Badge variant="outline" className="text-xs border-primary/40 text-primary shrink-0">
            Author Room
          </Badge>
        </header>

        <div className="flex-1 overflow-y-auto px-6 py-4 space-y-3">
          {loadingHall && (
            <div className="py-12 text-center text-sm text-muted-foreground">
              Opening the Author Room…
            </div>
          )}

          {hasMore && (
            <div className="flex justify-center">
              <button
                onClick={() => setPageCount((p) => p + 1)}
                className="flex items-center gap-1 text-xs font-sans text-muted-foreground hover:text-primary transition-colors"
                aria-label="Load older messages"
              >
                <ChevronUp className="h-3.5 w-3.5" /> Load older messages
              </button>
            </div>
          )}

          {messages?.map((m: ChatMessageRow) => {
            const isAuthor =
              admins?.has(m.user_id) ||
              (sanctuary.author_id !== null && m.user_id === sanctuary.author_id);
            const isBlocked = blockedSet?.has(m.user_id);
            const canDelete = user && (user.id === m.user_id || isAdmin);
            return (
              <div key={m.id} className="group flex items-start gap-3">
                <SeekerAvatar
                  style={m.profiles?.avatar_style}
                  imageUrl={m.profiles?.avatar_url}
                  alt="Seeker portrait"
                  className="h-8 w-8 shrink-0"
                  glyphClassName="text-sm"
                />
                <div
                  className={`flex-1 min-w-0 rounded-lg px-3 py-2 ${
                    isAuthor
                      ? "bg-gold-gradient text-gold-foreground border border-primary/60 shadow-[0_0_20px_rgba(212,175,55,0.25)]"
                      : "bg-white text-slate-900"
                  }`}
                >
                  <div className="flex items-baseline gap-2 mb-0.5 flex-wrap">
                    <span
                      className={`text-xs font-sans font-semibold ${
                        isAuthor ? "text-gold-foreground" : "text-slate-800"
                      }`}
                    >
                      {m.profiles?.display_name || m.profiles?.username || "Reader"}
                    </span>
                    {isAuthor && (
                      <span className="text-[10px] font-sans uppercase tracking-wider px-1.5 py-0.5 rounded bg-black/15 text-gold-foreground font-semibold">
                        Author
                      </span>
                    )}
                    {isBlocked && (
                      <span className="text-[10px] font-sans uppercase tracking-wider px-1.5 py-0.5 rounded bg-red-600 text-white">
                        Blocked
                      </span>
                    )}
                    <span
                      className={`text-[10px] ${
                        isAuthor ? "text-gold-foreground/70" : "text-slate-400"
                      }`}
                    >
                      {format(new Date(m.created_at), "HH:mm")}
                    </span>
                  </div>
                  <p className="font-body text-sm break-words">{m.body}</p>
                </div>
                <div className="flex items-center gap-1 shrink-0 pt-1">
                  <button
                    onClick={() => toggleLike(m)}
                    disabled={!user || m.user_id === user.id}
                    aria-label="Like message"
                    className={`flex items-center gap-1 text-xs px-1.5 py-1 rounded transition-colors ${
                      likedByMe.has(m.id)
                        ? "text-primary"
                        : "text-muted-foreground hover:text-primary"
                    } disabled:opacity-40`}
                  >
                    <Heart className={`h-3.5 w-3.5 ${likedByMe.has(m.id) ? "fill-current" : ""}`} />
                    {(likeCounts.get(m.id) ?? 0) > 0 && <span>{likeCounts.get(m.id)}</span>}
                  </button>
                  {canDelete && (
                    <button
                      onClick={() => deleteMessage(m.id)}
                      aria-label="Delete message"
                      className="opacity-0 group-hover:opacity-100 transition-opacity p-1 text-muted-foreground hover:text-destructive"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                  {isAdmin && m.user_id !== user.id && (
                    <button
                      onClick={() => toggleBlock(m.user_id)}
                      aria-label={isBlocked ? "Unblock user" : "Block user"}
                      className={`opacity-0 group-hover:opacity-100 transition-opacity p-1 ${
                        isBlocked
                          ? "text-destructive"
                          : "text-muted-foreground hover:text-destructive"
                      }`}
                    >
                      <Ban className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
          <div ref={endRef} />
        </div>

        <form onSubmit={send} className="p-4 border-t border-border/40 flex gap-2">
          <Input
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={`Write in ${sanctuary.title}'s Author Room…`}
            className="bg-input/50 border-border/40"
            maxLength={2000}
            disabled={!chatRoom}
          />
          <Button
            type="submit"
            disabled={!chatRoom}
            className="bg-gold-gradient text-gold-foreground"
            aria-label="Send message"
          >
            <Send className="h-4 w-4" />
          </Button>
        </form>
      </div>
    </div>
  );
}
