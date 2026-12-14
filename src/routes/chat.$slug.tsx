import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth-context";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Send, Heart, Trash2, Ban, ChevronUp } from "lucide-react";
import { format } from "date-fns";
import { useServerFn } from "@tanstack/react-start";
import {
  sendChatMessage,
  toggleMessageLike,
  deleteChatMessage,
  toggleUserBlock,
} from "@/lib/chat.functions";
import { SeekerAvatar } from "@/components/SeekerAvatar";

export const Route = createFileRoute("/chat/$slug")({
  component: ChatRoom,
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

function ChatRoom() {
  const { slug } = Route.useParams();
  const { user, isAdmin } = useAuth();
  const qc = useQueryClient();
  const [text, setText] = useState("");
  const endRef = useRef<HTMLDivElement>(null);

  const sendMsg = useServerFn(sendChatMessage);
  const toggleLikeFn = useServerFn(toggleMessageLike);
  const deleteMsgFn = useServerFn(deleteChatMessage);
  const toggleBlockFn = useServerFn(toggleUserBlock);

  const { data: room } = useQuery({
    queryKey: ["room", slug],
    enabled: !!user,
    queryFn: async () => {
      const { data } = await supabase.from("chat_rooms").select("*").eq("slug", slug).maybeSingle();
      return data;
    },
  });

  const [pageCount, setPageCount] = useState(1);
  const { data: messages } = useQuery({
    queryKey: ["messages", room?.id, pageCount],
    enabled: !!room,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("chat_messages")
        .select(
          "id, body, user_id, created_at, profiles:user_id(username, display_name, avatar_url, avatar_style)",
        )
        .eq("room_id", room!.id)
        .order("created_at", { ascending: false })
        .limit(pageCount * PAGE_SIZE);
      if (error) throw error;
      return (data ?? []).reverse();
    },
  });

  const totalLoaded = messages?.length ?? 0;
  const hasMore = room ? totalLoaded >= pageCount * PAGE_SIZE : false;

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
    queryKey: ["message-likes", room?.id, messageIds.join(",")],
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
    if (!room) return;
    const ch = supabase
      .channel(`room-${room.id}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "chat_messages", filter: `room_id=eq.${room.id}` },
        () => {
          qc.invalidateQueries({ queryKey: ["messages", room.id] });
        },
      )
      .on("postgres_changes", { event: "*", schema: "public", table: "message_likes" }, () => {
        qc.invalidateQueries({ queryKey: ["message-likes", room.id] });
      })
      .subscribe();
    return () => {
      supabase.removeChannel(ch);
    };
  }, [room, qc]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      toast.error("Sign in to chat.");
      return;
    }
    if (!text.trim() || !room) return;
    const body = text.trim();
    setText("");
    try {
      await sendMsg({ data: { roomId: room.id, body } });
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
      qc.invalidateQueries({ queryKey: ["message-likes", room?.id] });
    } catch (err: unknown) {
      toast.error(getErrorMessage(err, "Could not like message."));
    }
  };

  const deleteMessage = async (id: string) => {
    if (!confirm("Delete this message?")) return;
    try {
      await deleteMsgFn({ data: { messageId: id } });
      qc.invalidateQueries({ queryKey: ["messages", room?.id] });
    } catch (err: unknown) {
      toast.error(getErrorMessage(err, "Could not delete message."));
    }
  };

  const toggleBlock = async (targetUserId: string) => {
    if (!user || !isAdmin) return;
    if (
      !confirm(
        blockedSet?.has(targetUserId) ? "Unblock this user?" : "Block this user from posting?",
      )
    )
      return;
    try {
      await toggleBlockFn({
        data: { targetUserId, blocked: blockedSet?.has(targetUserId) ?? false },
      });
      qc.invalidateQueries({ queryKey: ["blocked-users"] });
    } catch (err: unknown) {
      toast.error(getErrorMessage(err, "Could not update block."));
    }
  };

  if (!user)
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
          Author chat rooms are now hosted exclusively inside each Sanctuary.
        </p>
        <Link to="/explore" className="inline-flex text-sm text-primary underline pt-2">
          Explore Sanctuaries
        </Link>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-[70vh]">
      <header className="px-6 py-4 border-b border-border/40">
        <h2 className="font-display text-2xl">{room.name}</h2>
        {room.description && (
          <p className="text-sm text-muted-foreground font-body italic">{room.description}</p>
        )}
      </header>

      <div className="flex-1 overflow-y-auto px-6 py-4 space-y-3">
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
        {messages?.map((m: ChatMessageRow) =>
          (() => {
            const isAuthor = admins?.has(m.user_id);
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
                  <div className="flex items-baseline gap-2">
                    {m.profiles?.username ? (
                      <Link
                        to="/u/$username"
                        params={{ username: m.profiles.username }}
                        className={`font-sans text-sm hover:underline ${isAuthor ? "text-gold-foreground font-semibold" : "text-slate-700"}`}
                      >
                        {m.profiles.display_name || m.profiles.username}
                        {isAuthor && (
                          <span className="ml-2 text-[10px] uppercase tracking-widest">Author</span>
                        )}
                        {isBlocked && (
                          <span className="ml-2 text-[10px] uppercase tracking-widest text-destructive">
                            Blocked
                          </span>
                        )}
                      </Link>
                    ) : (
                      <span className="font-sans text-sm">Reader</span>
                    )}
                    <span
                      className={`text-xs ${isAuthor ? "text-gold-foreground/70" : "text-slate-500"}`}
                    >
                      {format(new Date(m.created_at), "p")}
                    </span>
                  </div>
                  <p className="font-body break-words">{m.body}</p>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    onClick={() => toggleLike(m)}
                    className={`flex items-center gap-1 text-xs font-sans px-2 py-1 rounded-md transition-colors ${
                      likedByMe.has(m.id)
                        ? "text-primary"
                        : "text-muted-foreground/60 hover:text-primary opacity-0 group-hover:opacity-100"
                    } ${(likeCounts.get(m.id) ?? 0) > 0 ? "!opacity-100" : ""}`}
                    aria-label="Like message"
                  >
                    <Heart className={`h-3.5 w-3.5 ${likedByMe.has(m.id) ? "fill-current" : ""}`} />
                    {(likeCounts.get(m.id) ?? 0) > 0 && <span>{likeCounts.get(m.id)}</span>}
                  </button>
                  {isAdmin && user && user.id !== m.user_id && (
                    <button
                      onClick={() => toggleBlock(m.user_id)}
                      className="opacity-0 group-hover:opacity-100 transition-opacity text-xs px-1.5 py-1 rounded-md text-muted-foreground/60 hover:text-destructive"
                      aria-label={isBlocked ? "Unblock user" : "Block user"}
                      title={isBlocked ? "Unblock user" : "Block user"}
                    >
                      <Ban className="h-3.5 w-3.5" />
                    </button>
                  )}
                  {canDelete && (
                    <button
                      onClick={() => deleteMessage(m.id)}
                      className="opacity-0 group-hover:opacity-100 transition-opacity text-xs px-1.5 py-1 rounded-md text-muted-foreground/60 hover:text-destructive"
                      aria-label="Delete message"
                      title="Delete message"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
            );
          })(),
        )}
        {messages && messages.length === 0 && (
          <p className="text-center text-muted-foreground italic py-12">
            Silence. Be the first to speak.
          </p>
        )}
        <div ref={endRef} />
      </div>

      {room.author_only_post && !isAdmin ? (
        <p className="px-6 py-4 border-t border-border/40 text-sm text-muted-foreground italic">
          Only the author may speak here.
        </p>
      ) : (
        <form onSubmit={send} className="flex gap-2 px-6 py-4 border-t border-border/40">
          <Input
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={user ? "Speak into the dark…" : "Sign in to chat"}
            disabled={!user}
            aria-label="Chat message"
            className="bg-input/40 border-border/40 font-body"
          />
          <Button
            type="submit"
            disabled={!user || !text.trim()}
            aria-label="Send message"
            className="bg-gold-gradient text-gold-foreground"
          >
            <Send className="h-4 w-4" />
            <span className="sr-only">Send</span>
          </Button>
        </form>
      )}
    </div>
  );
}
