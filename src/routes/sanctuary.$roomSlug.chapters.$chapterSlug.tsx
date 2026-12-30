import { createFileRoute, Link, useNavigate, useParams } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth-context";
import { useUiMode } from "@/lib/ui-mode";
import { fetchRoomBySlug } from "@/lib/rooms";
import { getChapterRatingStats } from "@/lib/chapter.functions";
import { getRoomChapter, getRoomChapters } from "@/lib/room-data.functions";
import { runPrefetchPlannerAgent } from "@/lib/ui-swarm";
import {
  aggregateChapterReactions,
  estimateReadingStats,
  FONT_SIZE_CLASSES,
  formatShareQuote,
  LINE_SPACING_CLASSES,
  loadReaderPreferences,
  QUICK_REACTIONS,
  recordDailyRead,
  saveLastRead,
  saveReaderPreferences,
  type ReaderFontFamily,
  type ReaderFontSize,
  type ReaderLineSpacing,
  type ReaderPreferences,
} from "@/lib/reader-experience";
import { TRANSLATION_LANGUAGES, getTranslationLanguage } from "@/lib/translation-catalog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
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
  Quote,
  Languages,
  Loader2,
  Sparkles,
  BatteryLow,
  Type,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { useReadingProgress } from "@/hooks/use-reading-progress";
import { formatReadingDuration } from "@/lib/keeper-progress";

export const Route = createFileRoute("/sanctuary/$roomSlug/chapters/$chapterSlug")({
  component: SanctuaryChapterReader,
});

function SanctuaryChapterReader() {
  const { roomSlug, chapterSlug } = useParams({
    from: "/sanctuary/$roomSlug/chapters/$chapterSlug",
  });
  const navigate = useNavigate();
  const { user, isAdmin } = useAuth();
  const { mode, setMode } = useUiMode();
  const qc = useQueryClient();
  const fetchChapters = useServerFn(getRoomChapters);
  const fetchChapter = useServerFn(getRoomChapter);
  const fetchStats = useServerFn(getChapterRatingStats);

  const [commentText, setCommentText] = useState("");
  const [sendingReaction, setSendingReaction] = useState<string | null>(null);
  const [languageCode, setLanguageCode] = useState("en");
  const [pendingLanguageCode, setPendingLanguageCode] = useState("en");
  const [prefsOpen, setPrefsOpen] = useState(false);
  const [prefs, setPrefs] = useState<ReaderPreferences>(() => loadReaderPreferences());
  const [scrollPercent, setScrollPercent] = useState(0);

  const updatePrefs = (patch: Partial<ReaderPreferences>) => {
    setPrefs((prev) => {
      const next = { ...prev, ...patch };
      saveReaderPreferences(next);
      window.dispatchEvent(new CustomEvent("sanctuary:reader-prefs", { detail: next }));
      return next;
    });
  };

  useEffect(() => {
    const onScroll = () => {
      const doc = document.documentElement;
      const total = doc.scrollHeight - window.innerHeight;
      if (total <= 0) {
        setScrollPercent(100);
        return;
      }
      setScrollPercent(Math.min(100, Math.max(0, Math.round((window.scrollY / total) * 100))));
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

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

  useEffect(() => {
    if (!chapter) return;
    saveLastRead({
      roomSlug,
      chapterSlug: chapter.slug,
      chapterNumber: chapter.number,
      chapterTitle: chapter.title,
    });
    recordDailyRead();
  }, [roomSlug, chapter]);

  const currentIndex = chapters.findIndex((c) => c.slug === chapter?.slug);
  const prevChapter = currentIndex > 0 ? chapters[currentIndex - 1] : null;
  const nextChapter =
    currentIndex >= 0 && currentIndex < chapters.length - 1 ? chapters[currentIndex + 1] : null;

  // Idle background prefetch swarm: warm the next/previous chapter for instant page turns.
  useEffect(() => {
    if (!chapter || chapters.length === 0) return;
    const plan = runPrefetchPlannerAgent(chapters, chapter.slug);
    if (!plan.nextSlug) return;
    const nextSlug = plan.nextSlug;

    const runPrefetch = () => {
      void qc.prefetchQuery({
        queryKey: ["sanctuary-chapter", roomSlug, nextSlug],
        queryFn: () => fetchChapter({ data: { roomSlug, chapterSlug: nextSlug } }),
        staleTime: 60_000,
      });
    };

    const w = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    if (typeof w.requestIdleCallback === "function") {
      const id = w.requestIdleCallback(runPrefetch, { timeout: 2000 });
      return () => w.cancelIdleCallback?.(id);
    }
    const timer = window.setTimeout(runPrefetch, 400);
    return () => window.clearTimeout(timer);
  }, [chapter, chapters, roomSlug, qc, fetchChapter]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (tag === "input" || tag === "textarea" || tag === "select" || target?.isContentEditable) {
        return;
      }
      if (e.key === "ArrowLeft" && prevChapter) {
        void navigate({
          to: "/sanctuary/$roomSlug/chapters/$chapterSlug",
          params: { roomSlug, chapterSlug: prevChapter.slug },
        });
      } else if (e.key === "ArrowRight" && nextChapter) {
        void navigate({
          to: "/sanctuary/$roomSlug/chapters/$chapterSlug",
          params: { roomSlug, chapterSlug: nextChapter.slug },
        });
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [navigate, roomSlug, prevChapter, nextChapter]);

  const translationQuery = useQuery({
    queryKey: ["chapter-translation", chapter?.id, languageCode],
    enabled: !!chapter && languageCode !== "en",
    staleTime: Infinity,
    queryFn: async () => {
      if (!chapter || languageCode === "en") return null;
      const { data: sessionData } = await supabase.auth.getSession();
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (sessionData.session?.access_token) {
        headers.Authorization = `Bearer ${sessionData.session.access_token}`;
      }
      const response = await fetch("/api/public/translate", {
        method: "POST",
        headers,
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
      if (!response.ok || !payload.translation) {
        throw new Error(payload.error ?? "Translation unavailable.");
      }
      return payload;
    },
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

  const reactionCounts = useMemo(() => aggregateChapterReactions(comments), [comments]);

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

  const translation = languageCode === "en" ? null : translationQuery.data?.translation;
  const selectedLanguage = languageCode === "en" ? null : getTranslationLanguage(languageCode);
  const displayTitle = translation?.translatedTitle ?? chapter.title;
  const displaySummary = translation?.translatedSummary ?? chapter.summary;
  const paragraphs =
    translation?.translatedParagraphs ?? chapter.content.split(/\n\n+/).filter(Boolean);
  const stats = estimateReadingStats(chapter.content);
  const bookmarkedSet = new Set((lineBookmarks ?? []).map((b) => b.paragraph_index));

  const toggleChapterBookmark = async () => {
    if (!user) {
      toast.error("Sign in to bookmark this chapter.");
      return;
    }
    if (bookmark) {
      const { error } = await supabase.from("chapter_bookmarks").delete().eq("id", bookmark.id);
      if (error) return toast.error(error.message);
      toast.success("Bookmark removed.");
    } else {
      const { error } = await supabase
        .from("chapter_bookmarks")
        .insert({ user_id: user.id, chapter_id: chapter.id });
      if (error) return toast.error(error.message);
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

  const copyQuote = (paragraph: string) => {
    const formatted = formatShareQuote(paragraph, displayTitle, chapter.number, room.title);
    navigator.clipboard
      ?.writeText(formatted)
      .then(() => toast.success("Quote copied with sanctuary attribution."))
      .catch(() => toast.error("Could not copy quote."));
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
    if (error) return toast.error(error.message);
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
      if (error) return toast.error(error.message);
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
    if (error) return toast.error(error.message);
    setCommentText("");
    qc.invalidateQueries({ queryKey: ["comments", chapter.id] });
  };

  const deleteComment = async (id: string) => {
    const { error } = await supabase.from("comments").delete().eq("id", id);
    if (error) return toast.error(error.message);
    qc.invalidateQueries({ queryKey: ["comments", chapter.id] });
  };

  const handleShare = () => {
    if (navigator.clipboard) {
      navigator.clipboard.writeText(window.location.href);
      toast.success("Passage link copied to clipboard.");
    }
  };

  const bodyTypography = [
    prefs.fontFamily === "sans" ? "font-sans" : "font-body",
    FONT_SIZE_CLASSES[prefs.fontSize],
    LINE_SPACING_CLASSES[prefs.lineSpacing],
  ].join(" ");

  return (
    <>
      {/* Top Scroll Reading Progress Bar */}
      <div
        aria-hidden="true"
        className="fixed top-16 left-0 right-0 z-40 h-0.5 bg-border/30 pointer-events-none"
      >
        <div
          className="h-full bg-primary transition-[width] duration-150 shadow-[0_0_8px_var(--primary)]"
          style={{ width: `${scrollPercent}%` }}
        />
      </div>

      <article className="container mx-auto px-4 py-12 max-w-3xl">
        {/* Chapter Reader Header */}
        <div className="border-b border-border/40 pb-6 mb-10">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <Link
              to="/sanctuary/$roomSlug/chapters"
              params={{ roomSlug }}
              className="text-xs text-muted-foreground hover:text-foreground flex items-center gap-1.5"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> All Chapters
            </Link>

            <div className="flex flex-wrap items-center gap-2">
              <Button
                size="sm"
                variant={prefsOpen ? "default" : "outline"}
                onClick={() => setPrefsOpen((v) => !v)}
                className="text-xs"
                aria-label="Reading preferences"
              >
                <Type className="h-3.5 w-3.5 mr-1" /> Aa
              </Button>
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

          {/* Reading Preferences & Atmosphere Controls */}
          {prefsOpen && (
            <div className="mb-5 rounded-xl border border-border/50 bg-card/60 p-4 flex flex-wrap items-center justify-between gap-4 text-xs">
              <div className="flex items-center gap-2">
                <span className="text-muted-foreground">Size</span>
                {(["sm", "md", "lg", "xl"] as ReaderFontSize[]).map((sz) => (
                  <Button
                    key={sz}
                    size="sm"
                    variant={prefs.fontSize === sz ? "default" : "outline"}
                    onClick={() => updatePrefs({ fontSize: sz })}
                    className="h-7 px-2.5 text-[11px] uppercase"
                  >
                    {sz}
                  </Button>
                ))}
              </div>
              <div className="flex items-center gap-2">
                <span className="text-muted-foreground">Spacing</span>
                {(["cozy", "relaxed", "airy"] as ReaderLineSpacing[]).map((sp) => (
                  <Button
                    key={sp}
                    size="sm"
                    variant={prefs.lineSpacing === sp ? "default" : "outline"}
                    onClick={() => updatePrefs({ lineSpacing: sp })}
                    className="h-7 px-2.5 text-[11px] capitalize"
                  >
                    {sp}
                  </Button>
                ))}
              </div>
              <div className="flex items-center gap-2">
                <span className="text-muted-foreground">Font</span>
                {(["serif", "sans"] as ReaderFontFamily[]).map((ff) => (
                  <Button
                    key={ff}
                    size="sm"
                    variant={prefs.fontFamily === ff ? "default" : "outline"}
                    onClick={() => updatePrefs({ fontFamily: ff })}
                    className="h-7 px-2.5 text-[11px] capitalize"
                  >
                    {ff}
                  </Button>
                ))}
              </div>
              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  variant={prefs.ambientParticles ? "default" : "outline"}
                  onClick={() => updatePrefs({ ambientParticles: !prefs.ambientParticles })}
                  className="h-7 px-2.5 text-[11px]"
                >
                  <Sparkles className="h-3 w-3 mr-1" /> Ambient
                </Button>
                <Button
                  size="sm"
                  variant={prefs.batterySaver || mode === "swift" ? "default" : "outline"}
                  onClick={() => {
                    const nextSaver = !prefs.batterySaver;
                    updatePrefs({ batterySaver: nextSaver });
                    if (nextSaver) setMode("swift");
                  }}
                  className="h-7 px-2.5 text-[11px]"
                >
                  <BatteryLow className="h-3 w-3 mr-1" /> Battery Saver
                </Button>
              </div>
            </div>
          )}

          {/* 22-Language Chapter Translation Picker */}
          <div className="mb-4 flex flex-wrap items-center justify-center gap-2 rounded-lg border border-border/40 bg-card/30 px-3 py-2 text-xs">
            <Languages className="h-4 w-4 text-primary shrink-0" />
            <Select value={pendingLanguageCode} onValueChange={setPendingLanguageCode}>
              <SelectTrigger className="h-8 w-full sm:w-[190px] text-xs">
                <SelectValue placeholder="Language" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="en">English (Original)</SelectItem>
                {TRANSLATION_LANGUAGES.map((lang) => (
                  <SelectItem key={lang.code} value={lang.code}>
                    {lang.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button
              size="sm"
              variant="outline"
              disabled={translationQuery.isFetching || pendingLanguageCode === languageCode}
              onClick={() => setLanguageCode(pendingLanguageCode)}
              className="h-8 text-xs"
            >
              {translationQuery.isFetching ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 mr-1 animate-spin" /> Translating…
                </>
              ) : (
                "Translate"
              )}
            </Button>
            {translationQuery.error instanceof Error && (
              <span className="text-destructive text-[11px]">{translationQuery.error.message}</span>
            )}
          </div>

          <div className="space-y-2 text-center pt-4">
            <div className="flex flex-wrap items-center justify-center gap-2 text-[11px] font-sans text-muted-foreground pb-2">
              <span>{stats.label}</span>
              <span>·</span>
              <span>{formatReadingDuration(readingProgress.elapsedSeconds)} read</span>
              <span>·</span>
              <span>
                Checkpoints:{" "}
                {Math.min(
                  readingProgress.scrollIntervals,
                  readingProgress.requirements.minIntervals,
                )}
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
              {displayTitle}
            </h1>
            <p className="text-xs text-muted-foreground font-sans">
              Scribed by <strong className="text-foreground">{room.author_name}</strong> &bull;
              Published {new Date(chapter.published_at).toLocaleDateString()} &bull; Use ← / → keys
            </p>
            {displaySummary && (
              <p className="font-body text-sm md:text-base italic text-muted-foreground max-w-xl mx-auto pt-2">
                "{displaySummary}"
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
                      Average <span className="text-primary">{ratingStats.avg.toFixed(1)}</span> / 5
                      · {ratingStats.count} rating{ratingStats.count === 1 ? "" : "s"}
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

        {/* Chapter Written Text Content with Hover Bookmark + Copy Quote */}
        <div
          dir={selectedLanguage?.dir ?? "ltr"}
          className={`space-y-6 text-foreground/90 selection:bg-primary/20 ${bodyTypography}`}
        >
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
                <div className="mt-1.5 pl-4 flex items-center gap-3 md:mt-0 md:pl-0 md:absolute md:-left-11 md:top-1 md:flex-col md:gap-1 opacity-70 md:opacity-0 md:group-hover:opacity-100 transition-opacity">
                  <button
                    type="button"
                    onClick={() => void toggleLineBookmark(idx)}
                    className="inline-flex items-center gap-1 text-[11px] md:text-base text-muted-foreground hover:text-primary"
                    aria-label="Bookmark this passage"
                    title="Bookmark passage"
                  >
                    {marked ? (
                      <BookmarkCheck className="h-4 w-4 text-primary" />
                    ) : (
                      <Bookmark className="h-4 w-4" />
                    )}
                    <span className="md:hidden">{marked ? "Saved" : "Save"}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => copyQuote(p)}
                    className="inline-flex items-center gap-1 text-[11px] md:text-base text-muted-foreground hover:text-primary"
                    aria-label="Copy quote"
                    title="Copy formatted quote"
                  >
                    <Quote className="h-3.5 w-3.5" />
                    <span className="md:hidden">Quote</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        {/* Instant Chapter Reactions with Live Counter Badges */}
        <section className="mt-14 pt-8 border-t border-border/40 text-center space-y-4">
          <p className="font-sans text-xs uppercase tracking-widest text-muted-foreground">
            Instant Reaction
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2">
            {QUICK_REACTIONS.map(({ emoji, label }) => {
              const count = reactionCounts[label] ?? 0;
              return (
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
                  {count > 0 && (
                    <Badge variant="secondary" className="ml-0.5 px-1.5 py-0 text-[10px]">
                      {count}
                    </Badge>
                  )}
                </Button>
              );
            })}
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
        <div className="mt-12 pt-8 border-t border-border/40 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 sm:gap-4">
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
    </>
  );
}
