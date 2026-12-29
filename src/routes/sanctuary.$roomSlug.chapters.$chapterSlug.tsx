import { createFileRoute, Link, useParams } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth-context";
import { fetchRoomBySlug } from "@/lib/rooms";
import { getChapterRatingStats } from "@/lib/chapter.functions";
import { getRoomChapter, getRoomChapters } from "@/lib/room-data.functions";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import {
  Bookmark,
  BookmarkCheck,
  ArrowLeft,
  ArrowRight,
  Eye,
  Share2,
  Check,
  Star,
  MessageCircle,
  Trash2,
} from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { useReadingProgress } from "@/hooks/use-reading-progress";
import { formatReadingDuration } from "@/lib/keeper-progress";

const QUICK_REACTIONS = [
  { emoji: "🔥", label: "Thrilling" },
  { emoji: "😮", label: "Plot twist" },
  { emoji: "🥹", label: "Emotional" },
  { emoji: "💡", label: "Deep lore" },
  { emoji: "✨", label: "Masterpiece" },
] as const;

export const Route = createFileRoute("/sanctuary/$roomSlug/chapters/$chapterSlug")({
  component: SanctuaryChapterReader,
});

function SanctuaryChapterReader() {
  const { roomSlug, chapterSlug } = useParams({
    from: "/sanctuary/$roomSlug/chapters/$chapterSlug",
  });
  const { user, isAdmin } = useAuth();
  const qc = useQueryClient();
  const fetchChapters = useServerFn(getRoomChapters);
  const fetchChapter = useServerFn(getRoomChapter);
  const fetchStats = useServerFn(getChapterRatingStats);

  const [commentText, setCommentText] = useState("");
  const [sendingReaction, setSendingReaction] = useState<string | null>(null);

  const { data: room } = useQuery({
    queryKey: ["sanctuary-room", roomSlug],
    queryFn: () => fetchRoomBySlug(roomSlug),
  });

  const { data: chapters = [] } = useQuery({
    queryKey: ["sanctuary-chapters", roomSlug],
    queryFn: () => fetchChapters({ data: { roomSlug } }),
  });

  const { data: chapter, isLoading } = useQuery({
    queryKey: ["sanctuary-chapter", roomSlug, chapterSlug],
    queryFn: () => fetchChapter({ data: { roomSlug, chapterSlug } }),
  });

  const { data: bookmark } = useQuery({
    queryKey: ["chapter-bookmark", chapter?.id, user?.id],
    enabled: !!chapter && !!user,
    queryFn: async () => {
      const { data } = await supabase
        .from("chapter_bookmarks")
        .select("id")
        .eq("user_id", user!.id)
        .eq("chapter_id", chapter!.id)
        .maybeSingle();
      return data;
    },
  });

  const { data: lineBookmarks } = useQuery({
    queryKey: ["line-bookmarks", chapter?.id, user?.id],
    enabled: !!chapter && !!user,
    queryFn: async () => {
      const { data } = await supabase
        .from("line_bookmarks")
        .select("paragraph_index")
        .eq("user_id", user!.id)
        .eq("chapter_id", chapter!.id);
      return data ?? [];
    },
  });

  const { data: myRating } = useQuery({
    queryKey: ["chapter-rating", chapter?.id, user?.id],
    enabled: !!chapter && !!user,
    queryFn: async () => {
      const { data } = await supabase.rpc("my_chapter_rating", { _chapter_id: chapter!.id });
      return data == null ? null : { rating: data as number };
    },
  });

  const { data: ratingStats } = useQuery({
    queryKey: ["chapter-rating-stats", chapter?.id, user?.id],
    enabled: !!chapter && !!user,
    queryFn: () => fetchStats({ data: { chapterId: chapter!.id } }),
  });

  const { data: comments } = useQuery({
    queryKey: ["comments", chapter?.id],
    enabled: !!chapter && !!user,
    queryFn: async () => {
      const { data } = await supabase
        .from("comments")
        .select("id, user_id, body, created_at, profiles:user_id(display_name, username)")
        .eq("chapter_id", chapter!.id)
        .order("created_at", { ascending: false });
      return data ?? [];
    },
  });

  useEffect(() => {
    if (!chapter) return;
    const ch = supabase
      .channel(`sanctuary-comments-${chapter.id}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "comments", filter: `chapter_id=eq.${chapter.id}` },
        () => {
          qc.invalidateQueries({ queryKey: ["comments", chapter.id] });
        },
      )
      .subscribe();
    return () => {
      supabase.removeChannel(ch);
    };
  }, [chapter, qc]);

  const readingProgress = useReadingProgress({
    roomSlug,
    chapterId: chapter?.id,
    chapterNumber: chapter?.number,
  });

  if (isLoading || !room) {
    return (
      <div className="container mx-auto px-4 py-24 text-center text-muted-foreground">
        Opening the scroll…
      </div>
    );
  }

  if (!chapter) {
    return (
      <div className="container mx-auto px-4 py-24 text-center max-w-md">
        <h1 className="font-display text-2xl font-bold">Chapter Not Found</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          This chapter has not yet been unrolled in this sanctuary.
        </p>
        <Button asChild className="mt-6" variant="outline">
          <Link to="/sanctuary/$roomSlug/chapters" params={{ roomSlug }}>
            Return to Chapter List
          </Link>
        </Button>
      </div>
    );
  }

  const currentIndex = chapters.findIndex((c) => c.slug === chapter.slug);
  const prevChapter = currentIndex > 0 ? chapters[currentIndex - 1] : null;
  const nextChapter =
    currentIndex >= 0 && currentIndex < chapters.length - 1 ? chapters[currentIndex + 1] : null;

  const bookmarkedSet = new Set((lineBookmarks ?? []).map((b) => b.paragraph_index));

  const toggleChapterBookmark = async () => {
    if (!user) {
      toast.error("Sign in to bookmark this chapter.");
      return;
    }
    if (bookmark) {
      const { error } = await supabase.from("chapter_bookmarks").delete().eq("id", bookmark.id);
      if (error) {
        toast.error(error.message);
        return;
      }
      toast.success("Bookmark removed.");
    } else {
      const { error } = await supabase
        .from("chapter_bookmarks")
        .insert({ user_id: user.id, chapter_id: chapter.id });
      if (error) {
        toast.error(error.message);
        return;
      }
      toast.success("Chapter bookmarked in your seeker ledger.");
    }
    qc.invalidateQueries({ queryKey: ["chapter-bookmark", chapter.id, user.id] });
  };

  const toggleLineBookmark = async (idx: number) => {
    if (!user) {
      toast.error("Sign in to bookmark a passage.");
      return;
    }
    if (bookmarkedSet.has(idx)) {
      await supabase
        .from("line_bookmarks")
        .delete()
        .eq("user_id", user.id)
        .eq("chapter_id", chapter.id)
        .eq("paragraph_index", idx);
    } else {
      await supabase
        .from("line_bookmarks")
        .insert({ user_id: user.id, chapter_id: chapter.id, paragraph_index: idx });
    }
    qc.invalidateQueries({ queryKey: ["line-bookmarks", chapter.id, user.id] });
  };

  const rateChapter = async (stars: number) => {
    if (!user) {
      toast.error("Sign in to rate this chapter.");
      return;
    }
    const { error } = await supabase
      .from("chapter_ratings")
      .upsert(
        { user_id: user.id, chapter_id: chapter.id, rating: stars },
        { onConflict: "chapter_id,user_id" },
      );
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success(`Rated ${stars} star${stars === 1 ? "" : "s"}.`);
    qc.invalidateQueries({ queryKey: ["chapter-rating", chapter.id, user.id] });
    qc.invalidateQueries({ queryKey: ["chapter-rating-stats", chapter.id] });
    qc.invalidateQueries({ queryKey: ["chapter-ratings", "all"] });
  };

  const postReaction = async (emoji: string, label: string) => {
    if (!user) {
      toast.error("Sign in to leave an instant reaction.");
      return;
    }
    setSendingReaction(label);
    try {
      const { error } = await supabase
        .from("comments")
        .insert({ chapter_id: chapter.id, user_id: user.id, body: `${emoji} ${label}` });
      if (error) {
        toast.error(error.message);
        return;
      }
      toast.success(`Reacted with ${emoji} ${label}`);
      qc.invalidateQueries({ queryKey: ["comments", chapter.id] });
    } finally {
      setSendingReaction(null);
    }
  };

  const postComment = async () => {
    if (!user) {
      toast.error("Sign in to leave a whisper.");
      return;
    }
    if (!commentText.trim()) return;
    const { error } = await supabase
      .from("comments")
      .insert({ chapter_id: chapter.id, user_id: user.id, body: commentText.trim() });
    if (error) {
      toast.error(error.message);
      return;
    }
    setCommentText("");
    qc.invalidateQueries({ queryKey: ["comments", chapter.id] });
  };

  const deleteComment = async (id: string) => {
    const { error } = await supabase.from("comments").delete().eq("id", id);
    if (error) {
      toast.error(error.message);
      return;
    }
    qc.invalidateQueries({ queryKey: ["comments", chapter.id] });
  };

  const handleShare = () => {
    if (navigator.clipboard) {
      navigator.clipboard.writeText(window.location.href);
      toast.success("Passage link copied to clipboard.");
    }
  };

  const paragraphs = chapter.content.split(/\n\n+/).filter(Boolean);

  return (
    <article className="container mx-auto px-4 py-12 max-w-3xl">
      {/* Chapter Reader Header */}
      <div className="border-b border-border/40 pb-6 mb-10">
        <div className="flex items-center justify-between gap-2 mb-4">
          <Link
            to="/sanctuary/$roomSlug/chapters"
            params={{ roomSlug }}
            className="text-xs text-muted-foreground hover:text-foreground flex items-center gap-1.5"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> All Chapters
          </Link>

          <div className="flex items-center gap-2">
            <Button
              size="sm"
              variant="ghost"
              onClick={handleShare}
              className="text-xs text-muted-foreground"
            >
              <Share2 className="h-3.5 w-3.5 mr-1" /> Share
            </Button>
            <Button
              size="sm"
              variant={bookmark ? "default" : "outline"}
              onClick={() => void toggleChapterBookmark()}
              className={`text-xs ${bookmark ? "bg-gold-gradient text-gold-foreground" : ""}`}
            >
              {bookmark ? (
                <>
                  <BookmarkCheck className="h-3.5 w-3.5 mr-1" /> Bookmarked
                </>
              ) : (
                <>
                  <Bookmark className="h-3.5 w-3.5 mr-1" /> Bookmark
                </>
              )}
            </Button>
          </div>
        </div>

        <div className="space-y-2 text-center pt-4">
          <div className="flex flex-wrap items-center justify-center gap-2 text-[11px] font-sans text-muted-foreground pb-2">
            <span>{formatReadingDuration(readingProgress.elapsedSeconds)} read</span>
            <span>·</span>
            <span>
              Checkpoints:{" "}
              {Math.min(readingProgress.scrollIntervals, readingProgress.requirements.minIntervals)}
              /{readingProgress.requirements.minIntervals}
            </span>
            <span>·</span>
            <span>Depth: {readingProgress.maxScrollPercent}%</span>
            {readingProgress.keeperUnlocked && (
              <Badge
                variant="outline"
                className="text-[10px] border-emerald-500/40 text-emerald-400"
              >
                <Check className="h-3 w-3 mr-1" /> Unlocked in Keeper
              </Badge>
            )}
          </div>
          <Badge
            variant="outline"
            className="text-xs border-primary/50 text-primary tracking-widest uppercase"
          >
            {room.title} &bull; Chapter {chapter.number}
          </Badge>
          <h1 className="font-display text-3xl sm:text-4xl md:text-5xl font-bold text-glow">
            {chapter.title}
          </h1>
          <p className="text-xs text-muted-foreground font-sans">
            Scribed by <strong className="text-foreground">{room.author_name}</strong> &bull;
            Published {new Date(chapter.published_at).toLocaleDateString()}
          </p>
          {chapter.summary && (
            <p className="font-body text-sm md:text-base italic text-muted-foreground max-w-xl mx-auto pt-2">
              "{chapter.summary}"
            </p>
          )}

          {/* 5-Star Chapter Rating */}
          <div className="pt-4">
            <div className="flex items-center justify-center gap-1.5">
              {[1, 2, 3, 4, 5].map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => void rateChapter(s)}
                  aria-label={`Rate ${s} stars`}
                  className="text-primary/70 hover:text-primary hover:scale-110 transition-all"
                >
                  <Star
                    className={`h-5 w-5 ${(myRating?.rating ?? 0) >= s ? "fill-current text-primary" : ""}`}
                  />
                </button>
              ))}
            </div>
            {ratingStats ? (
              <p className="mt-2 font-sans text-[11px] tracking-widest uppercase text-muted-foreground">
                {ratingStats.count > 0 ? (
                  <>
                    Average <span className="text-primary">{ratingStats.avg.toFixed(1)}</span> / 5 ·{" "}
                    {ratingStats.count} rating{ratingStats.count === 1 ? "" : "s"}
                  </>
                ) : (
                  <>No ratings yet — be the first</>
                )}
              </p>
            ) : !user ? (
              <p className="mt-2 font-sans text-[11px] tracking-widest uppercase text-muted-foreground">
                Sign in to rate & view community ratings.
              </p>
            ) : null}
          </div>
        </div>
      </div>

      {/* Chapter Written Text Content with Hover Paragraph Bookmarks */}
      <div className="space-y-6 font-body text-lg md:text-xl leading-relaxed text-foreground/90 selection:bg-primary/20">
        {paragraphs.map((p, idx) => {
          const marked = bookmarkedSet.has(idx);
          return (
            <div key={idx} className="group relative">
              <p
                className={`indent-6 sm:indent-8 ${
                  marked ? "border-l-2 border-primary pl-4" : "pl-4 border-l-2 border-transparent"
                }`}
              >
                {p}
              </p>
              <button
                type="button"
                onClick={() => void toggleLineBookmark(idx)}
                className="absolute -left-6 top-1 opacity-0 group-hover:opacity-100 transition-opacity text-muted-foreground hover:text-primary"
                aria-label="Bookmark this passage"
              >
                {marked ? (
                  <BookmarkCheck className="h-4 w-4 text-primary" />
                ) : (
                  <Bookmark className="h-4 w-4" />
                )}
              </button>
            </div>
          );
        })}
      </div>

      {/* Instant Chapter Reactions */}
      <section className="mt-14 pt-8 border-t border-border/40 text-center space-y-4">
        <p className="font-sans text-xs uppercase tracking-widest text-muted-foreground">
          Instant Reaction
        </p>
        <div className="flex flex-wrap items-center justify-center gap-2">
          {QUICK_REACTIONS.map(({ emoji, label }) => (
            <Button
              key={label}
              type="button"
              size="sm"
              variant="outline"
              disabled={sendingReaction === label}
              onClick={() => void postReaction(emoji, label)}
              className="rounded-full border-border/60 bg-card/50 hover:border-primary/60 hover:bg-primary/10 text-xs gap-1.5"
            >
              <span>{emoji}</span>
              <span>{label}</span>
            </Button>
          ))}
        </div>
      </section>

      {/* Post-Reading Section: Speak to The Keeper */}
      <div className="mt-12 p-6 rounded-2xl border border-primary/40 bg-gradient-to-r from-card/80 via-primary/5 to-card/80 text-center space-y-3">
        <Eye className="h-7 w-7 text-primary mx-auto animate-pulse" />
        <h3 className="font-display text-xl font-bold">Have questions regarding this passage?</h3>
        <p className="text-xs text-muted-foreground max-w-md mx-auto">
          The Keeper of {room.title} is waiting in the archive halls to illuminate hidden meanings
          and discuss the lore.
        </p>
        <Button asChild className="bg-gold-gradient text-gold-foreground font-sans text-xs px-6">
          <Link to="/sanctuary/$roomSlug/keeper" params={{ roomSlug }}>
            Discuss with The Keeper <ArrowRight className="h-3.5 w-3.5 ml-1.5" />
          </Link>
        </Button>
      </div>

      {/* Live Whispers / Comments */}
      <section className="mt-14 pt-10 border-t border-border/40">
        <h2 className="font-display text-2xl mb-5 flex items-center gap-2.5">
          <MessageCircle className="h-5 w-5 text-primary" /> Whispers
        </h2>

        {user ? (
          <div className="mb-8">
            <Textarea
              value={commentText}
              onChange={(e) => setCommentText(e.target.value)}
              placeholder="Leave a whisper…"
              aria-label="Write a comment"
              className="bg-card/40 border-border/40 font-body"
              rows={3}
            />
            <Button
              type="button"
              onClick={() => void postComment()}
              className="mt-3 bg-gold-gradient text-gold-foreground font-sans"
              size="sm"
            >
              Send into the dark
            </Button>
          </div>
        ) : (
          <p className="mb-8 text-sm text-muted-foreground">
            <Link
              to="/auth"
              search={{
                next: `/sanctuary/${encodeURIComponent(roomSlug)}/chapters/${encodeURIComponent(chapterSlug)}`,
              }}
              className="text-primary underline"
            >
              Sign in
            </Link>{" "}
            to rate, react, or leave a whisper.
          </p>
        )}

        <div className="space-y-3">
          {comments?.map(
            (c: {
              id: string;
              user_id: string;
              body: string;
              profiles?: { display_name?: string | null; username?: string | null } | null;
            }) => (
              <div
                key={c.id}
                className="group rounded-lg border border-border/40 bg-card/40 p-4 flex justify-between gap-3"
              >
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-sans text-primary mb-1">
                    {c.profiles?.display_name || c.profiles?.username || "Reader"}
                  </p>
                  <p className="font-body break-words">{c.body}</p>
                </div>
                {user && (user.id === c.user_id || isAdmin) && (
                  <button
                    type="button"
                    onClick={() => void deleteComment(c.id)}
                    className="opacity-0 group-hover:opacity-100 transition-opacity text-muted-foreground hover:text-destructive shrink-0"
                    aria-label="Delete comment"
                    title={isAdmin && user.id !== c.user_id ? "Delete (admin)" : "Delete"}
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
              </div>
            ),
          )}
          {user && comments && comments.length === 0 && (
            <p className="text-sm text-muted-foreground italic">No whispers yet. Be the first.</p>
          )}
        </div>
      </section>

      {/* Pagination Navigation */}
      <div className="mt-12 pt-8 border-t border-border/40 flex items-center justify-between gap-4">
        {prevChapter ? (
          <Button asChild variant="outline" size="sm">
            <Link
              to="/sanctuary/$roomSlug/chapters/$chapterSlug"
              params={{ roomSlug, chapterSlug: prevChapter.slug }}
              className="flex items-center gap-1.5"
            >
              <ArrowLeft className="h-4 w-4" /> Previous: Ch {prevChapter.number}
            </Link>
          </Button>
        ) : (
          <div />
        )}

        {nextChapter ? (
          <Button asChild className="bg-gold-gradient text-gold-foreground font-sans" size="sm">
            <Link
              to="/sanctuary/$roomSlug/chapters/$chapterSlug"
              params={{ roomSlug, chapterSlug: nextChapter.slug }}
              className="flex items-center gap-1.5"
            >
              Next: Ch {nextChapter.number} <ArrowRight className="h-4 w-4" />
            </Link>
          </Button>
        ) : (
          <Button asChild variant="outline" size="sm">
            <Link to="/sanctuary/$roomSlug/chapters" params={{ roomSlug }}>
              All Chapters Scribed <Check className="h-4 w-4 ml-1.5" />
            </Link>
          </Button>
        )}
      </div>
    </article>
  );
}
