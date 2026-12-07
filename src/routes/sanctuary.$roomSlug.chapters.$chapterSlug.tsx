import { createFileRoute, Link, useParams } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { fetchRoomBySlug, fetchRoomChapters, fetchRoomChapterBySlug } from "@/lib/rooms";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth-context";
import { getChapterRatingStats } from "@/lib/chapter.functions";
import { getTranslationLanguage, TRANSLATION_LANGUAGES } from "@/lib/translation-catalog";
import { ChapterReactions } from "@/components/ChapterReactions";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  Bookmark,
  ArrowLeft,
  ArrowRight,
  Eye,
  Share2,
  Check,
  Languages,
  Loader2,
  RefreshCw,
  MessageCircle,
  Trash2,
} from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

const translationGroups = Array.from(new Set(TRANSLATION_LANGUAGES.map((l) => l.group)));

export const Route = createFileRoute("/sanctuary/$roomSlug/chapters/$chapterSlug")({
  component: SanctuaryChapterReader,
});

function SanctuaryChapterReader() {
  const { roomSlug, chapterSlug } = useParams({
    from: "/sanctuary/$roomSlug/chapters/$chapterSlug",
  });
  const { user, isAdmin } = useAuth();
  const qc = useQueryClient();
  const fetchStats = useServerFn(getChapterRatingStats);

  const [bookmarked, setBookmarked] = useState(false);
  const [commentText, setCommentText] = useState("");
  const [languageCode, setLanguageCode] = useState("en");
  const [pendingLanguageCode, setPendingLanguageCode] = useState("en");

  const { data: room } = useQuery({
    queryKey: ["sanctuary-room", roomSlug],
    queryFn: () => fetchRoomBySlug(roomSlug),
  });

  const { data: chapters = [] } = useQuery({
    queryKey: ["sanctuary-chapters", roomSlug],
    queryFn: () => fetchRoomChapters(roomSlug),
  });

  const { data: chapter, isLoading } = useQuery({
    queryKey: ["sanctuary-chapter", roomSlug, chapterSlug],
    queryFn: () => fetchRoomChapterBySlug(roomSlug, chapterSlug),
  });

  const isUuidChapter = Boolean(
    chapter?.id && /^[0-9a-f]{8}-[0-9a-f]{4}-/i.test(chapter.id)
  );

  const { data: myRating } = useQuery({
    queryKey: ["chapter-rating", chapter?.id, user?.id],
    enabled: Boolean(isUuidChapter && user),
    queryFn: async () => {
      const { data } = await supabase.rpc("my_chapter_rating", { _chapter_id: chapter!.id });
      return data == null ? null : { rating: data as number };
    },
  });

  const { data: ratingStats } = useQuery({
    queryKey: ["chapter-rating-stats", chapter?.id],
    enabled: isUuidChapter,
    queryFn: () => fetchStats({ data: { chapterId: chapter!.id } }),
  });

  const { data: comments } = useQuery({
    queryKey: ["comments", chapter?.id],
    enabled: Boolean(isUuidChapter && user),
    queryFn: async () => {
      const { data } = await supabase
        .from("comments")
        .select("id, body, user_id, created_at, profiles:user_id(username, display_name)")
        .eq("chapter_id", chapter!.id)
        .order("created_at", { ascending: false });
      return data ?? [];
    },
  });

  const translationQuery = useQuery({
    queryKey: ["chapter-translation", chapter?.id, languageCode],
    enabled: Boolean(isUuidChapter && languageCode !== "en"),
    staleTime: Infinity,
    queryFn: async () => {
      if (!chapter || languageCode === "en") return null;
      const response = await fetch("/api/public/translate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ chapterId: chapter.id, languageCode }),
      });
      const payload = (await response.json()) as {
        error?: string;
        reviewed?: boolean;
        translation?: {
          translatedTitle: string;
          translatedSummary: string | null;
          translatedParagraphs: string[];
        };
      };
      if (!response.ok || !payload.translation) throw new Error(payload.error ?? "Translation unavailable.");
      return payload;
    },
  });

  if (isLoading || !room) {
    return <div className="container mx-auto px-4 py-24 text-center text-muted-foreground">Opening the scroll…</div>;
  }

  if (!chapter) {
    return (
      <div className="container mx-auto px-4 py-24 text-center max-w-md">
        <h1 className="font-display text-2xl font-bold">Chapter Not Found</h1>
        <p className="mt-2 text-sm text-muted-foreground">This chapter has not yet been unrolled in this sanctuary.</p>
        <Button asChild className="mt-6" variant="outline">
          <Link to="/sanctuary/$roomSlug/chapters" params={{ roomSlug }}>
            Return to Chapter List
          </Link>
        </Button>
      </div>
    );
  }

  const translation = languageCode === "en" ? null : translationQuery.data?.translation;
  const selectedLanguage = languageCode === "en" ? null : getTranslationLanguage(languageCode);
  const displayTitle = translation?.translatedTitle ?? chapter.title;
  const displaySummary = translation?.translatedSummary ?? chapter.summary;
  const paragraphs = translation?.translatedParagraphs ?? chapter.content.split(/\n\n+/).filter(Boolean);

  const currentIndex = chapters.findIndex((c) => c.slug === chapter.slug);
  const prevChapter = currentIndex > 0 ? chapters[currentIndex - 1] : null;
  const nextChapter = currentIndex >= 0 && currentIndex < chapters.length - 1 ? chapters[currentIndex + 1] : null;

  const handleBookmark = () => {
    setBookmarked(!bookmarked);
    toast.success(bookmarked ? "Bookmark removed." : "Chapter bookmarked in your seeker ledger.");
  };

  const handleShare = async () => {
    if (typeof navigator !== "undefined" && navigator.share) {
      try {
        await navigator.share({ title: displayTitle, url: window.location.href });
        return;
      } catch {
        // fallback to clipboard
      }
    }
    if (navigator.clipboard) {
      navigator.clipboard.writeText(window.location.href);
      toast.success("Passage link copied to clipboard.");
    }
  };

  const rateChapter = async (stars: number) => {
    if (!user) { toast.error("Sign in to rate."); return; }
    if (!isUuidChapter) { toast.info("Ratings are available on published Supabase chapters."); return; }
    const { error } = await supabase.from("chapter_ratings").upsert(
      { user_id: user.id, chapter_id: chapter.id, rating: stars },
      { onConflict: "chapter_id,user_id" }
    );
    if (error) { toast.error(error.message); return; }
    qc.invalidateQueries({ queryKey: ["chapter-rating", chapter.id, user.id] });
    qc.invalidateQueries({ queryKey: ["chapter-rating-stats", chapter.id] });
    qc.invalidateQueries({ queryKey: ["chapter-ratings", "all"] });
    toast.success(`Rated ${stars} star${stars === 1 ? "" : "s"}.`);
  };

  const postComment = async () => {
    if (!user) { toast.error("Sign in to comment."); return; }
    if (!commentText.trim() || !isUuidChapter) return;
    const { error } = await supabase.from("comments").insert({
      chapter_id: chapter.id,
      user_id: user.id,
      body: commentText.trim(),
    });
    if (error) { toast.error(error.message); return; }
    setCommentText("");
    qc.invalidateQueries({ queryKey: ["comments", chapter.id] });
    toast.success("Whisper sent into the dark.");
  };

  const deleteComment = async (id: string) => {
    const { error } = await supabase.from("comments").delete().eq("id", id);
    if (error) { toast.error(error.message); return; }
    qc.invalidateQueries({ queryKey: ["comments", chapter.id] });
  };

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
            <Button size="sm" variant="ghost" onClick={() => void handleShare()} className="text-xs text-muted-foreground">
              <Share2 className="h-3.5 w-3.5 mr-1" /> Share
            </Button>
            <Button
              size="sm"
              variant={bookmarked ? "default" : "outline"}
              onClick={handleBookmark}
              className={`text-xs ${bookmarked ? "bg-gold-gradient text-gold-foreground" : ""}`}
            >
              <Bookmark className="h-3.5 w-3.5 mr-1" /> {bookmarked ? "Bookmarked" : "Bookmark"}
            </Button>
          </div>
        </div>

        <div className="space-y-2 text-center pt-4">
          <Badge variant="outline" className="text-xs border-primary/50 text-primary tracking-widest uppercase">
            {room.title} &bull; Chapter {chapter.number}
          </Badge>
          <h1 className="font-display text-3xl sm:text-4xl md:text-5xl font-bold text-glow">
            {displayTitle}
          </h1>
          <p className="text-xs text-muted-foreground font-sans">
            Scribed by <strong className="text-foreground">{room.author_name}</strong> &bull; Published {new Date(chapter.published_at).toLocaleDateString()}
          </p>
          {displaySummary && (
            <p className="font-body text-sm md:text-base italic text-muted-foreground max-w-xl mx-auto pt-2">
              "{displaySummary}"
            </p>
          )}
        </div>

        {/* Translation Bar (for live Supabase chapters) */}
        {isUuidChapter && (
          <section className="mx-auto mt-8 max-w-xl border border-primary/30 bg-card/50 p-4 sm:p-5 text-left shadow-arcane rounded-xl">
            <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
              <div>
                <label htmlFor="sanctuary-chapter-language" className="mb-1.5 block font-sans text-xs uppercase tracking-widest text-muted-foreground">
                  Translate Chapter
                </label>
                <Select value={pendingLanguageCode} onValueChange={setPendingLanguageCode}>
                  <SelectTrigger id="sanctuary-chapter-language" aria-label="Choose chapter language">
                    <SelectValue placeholder="Choose a language" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="en">English · Original</SelectItem>
                    {translationGroups.map((group) => (
                      <SelectGroup key={group}>
                        <SelectLabel>{group}</SelectLabel>
                        {TRANSLATION_LANGUAGES.filter((l) => l.group === group).map((language) => (
                          <SelectItem key={language.code} value={language.code}>
                            {language.nativeName} · {language.name}
                          </SelectItem>
                        ))}
                      </SelectGroup>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <Button
                onClick={() => setLanguageCode(pendingLanguageCode)}
                disabled={pendingLanguageCode === "en" || translationQuery.isFetching}
                className="bg-gold-gradient font-sans text-gold-foreground"
              >
                {translationQuery.isFetching ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Languages className="mr-2 h-4 w-4" />}
                Translate
              </Button>
            </div>
            {translationQuery.error instanceof Error && (
              <div className="mt-3 flex items-center justify-between text-xs text-destructive">
                <span>{translationQuery.error.message}</span>
                <Button variant="outline" size="sm" onClick={() => translationQuery.refetch()}>
                  <RefreshCw className="mr-1.5 h-3 w-3" /> Retry
                </Button>
              </div>
            )}
            {translation && languageCode !== "en" && (
              <div className="mt-3 flex items-center justify-between text-xs text-muted-foreground">
                <span>{translationQuery.data?.reviewed ? "Author-reviewed translation." : "AI translation · English available."}</span>
                <Button variant="link" size="sm" onClick={() => { setPendingLanguageCode("en"); setLanguageCode("en"); }} className="h-auto p-0 text-primary">
                  View English
                </Button>
              </div>
            )}
          </section>
        )}
      </div>

      {/* Chapter Written Text Content */}
      <div className="space-y-6 font-body text-lg md:text-xl leading-relaxed text-foreground/90 selection:bg-primary/20" dir={selectedLanguage?.dir ?? "ltr"}>
        {paragraphs.map((p, idx) => (
          <p key={idx} className="indent-6 sm:indent-8">
            {p}
          </p>
        ))}
      </div>

      {/* Inline Mood Reactions & 1-5 Star Rating */}
      <ChapterReactions
        chapterId={chapter.id}
        chapterNumber={chapter.number}
        myRating={myRating?.rating ?? null}
        ratingStats={ratingStats}
        onRate={rateChapter}
      />

      {/* Post-Reading Section: Speak to The Keeper */}
      <div className="mt-12 p-6 rounded-2xl border border-primary/40 bg-gradient-to-r from-card/80 via-primary/5 to-card/80 text-center space-y-3">
        <Eye className="h-7 w-7 text-primary mx-auto animate-pulse" />
        <h3 className="font-display text-xl font-bold">Have questions regarding this passage?</h3>
        <p className="text-xs text-muted-foreground max-w-md mx-auto">
          The Keeper of {room.title} is waiting in the archive halls to illuminate hidden meanings and discuss the lore.
        </p>
        <div className="flex flex-wrap justify-center gap-3">
          <Button asChild className="bg-gold-gradient text-gold-foreground font-sans text-xs px-6">
            <Link to="/sanctuary/$roomSlug/keeper" params={{ roomSlug }}>
              Discuss with The Keeper <ArrowRight className="h-3.5 w-3.5 ml-1.5" />
            </Link>
          </Button>
          <Button asChild variant="outline" className="font-sans text-xs px-6 border-primary/40">
            <Link to="/sanctuary/$roomSlug/characters" params={{ roomSlug }}>
              Speak with Characters
            </Link>
          </Button>
        </div>
      </div>

      {/* Whispers Comments Section (for live Supabase chapters) */}
      {isUuidChapter && (
        <section className="mt-14 pt-10 border-t border-border/40">
          <h2 className="font-display text-2xl sm:text-3xl mb-6 flex items-center gap-3">
            <MessageCircle className="h-6 w-6 text-primary" /> Whispers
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
              <Button onClick={() => void postComment()} className="mt-3 bg-gold-gradient text-gold-foreground font-sans" size="sm">
                Send into the dark
              </Button>
            </div>
          ) : (
            <p className="mb-8 text-sm text-muted-foreground">
              <Link to="/auth" className="text-primary underline">Sign in</Link> to read or leave a whisper.
            </p>
          )}
          <div className="space-y-4">
            {comments?.map((c: any) => (
              <div key={c.id} className="group rounded-lg border border-border/40 bg-card/40 p-4 flex justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-sans text-primary mb-1">
                    {c.profiles?.display_name || c.profiles?.username || "Reader"}
                  </p>
                  <p className="font-body break-words">{c.body}</p>
                </div>
                {user && (user.id === c.user_id || isAdmin) && (
                  <button
                    onClick={() => void deleteComment(c.id)}
                    className="p-1.5 opacity-80 md:opacity-0 md:group-hover:opacity-100 transition-opacity text-muted-foreground hover:text-destructive shrink-0"
                    aria-label="Delete comment"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
              </div>
            ))}
            {user && comments && comments.length === 0 && (
              <p className="text-muted-foreground italic text-sm">No whispers yet. Be the first.</p>
            )}
          </div>
        </section>
      )}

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
