import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth-context";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Bookmark, BookmarkCheck, MessageCircle, ArrowLeft, Star, Trash2, Languages, Loader2, RefreshCw, Sparkles } from "lucide-react";
import { useState, useEffect } from "react";
import { toast } from "sonner";
import { useServerFn } from "@tanstack/react-start";
import { getChapterRatingStats } from "@/lib/chapter.functions";
import { getTranslationLanguage, TRANSLATION_LANGUAGES } from "@/lib/translation-catalog";
import type { Database } from "@/integrations/supabase/types";
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { ChapterReactions } from "@/components/ChapterReactions";

type Chapter = Database["public"]["Tables"]["chapters"]["Row"];

const translationGroups = Array.from(new Set(TRANSLATION_LANGUAGES.map((language) => language.group)));

export const Route = createFileRoute("/chapters/$slug")({
  loader: async ({ params }): Promise<{ chapter: Chapter }> => {
    const { data, error } = await supabase
      .from("chapters")
      .select("*")
      .eq("slug", params.slug)
      .maybeSingle();
    if (error) throw error;
    if (!data) throw notFound();
    return { chapter: data };
  },
  head: ({ params, loaderData }) => {
    const ch = loaderData?.chapter;
    const url = `https://the-truth-chronicles-reader.lovable.app/chapters/${params.slug}`;
    const title = ch
      ? `Chapter ${ch.number}: ${ch.title} — The Boy Who Saw The Truth`
      : "Chapter — The Boy Who Saw The Truth";
    const description = ch?.summary
      ? ch.summary.slice(0, 158)
      : "Read this chapter of The Boy Who Saw The Truth, a serial novel of veils and shadows.";
    return {
      meta: [
        { title },
        { name: "description", content: description },
        { property: "og:title", content: title },
        { property: "og:description", content: description },
        { property: "og:type", content: "article" },
        { property: "og:url", content: url },
      ],
      links: [{ rel: "canonical", href: url }],
      scripts: ch
        ? [
            {
              type: "application/ld+json",
              children: JSON.stringify({
                "@context": "https://schema.org",
                "@type": "Article",
                headline: ch.title,
                datePublished: ch.published_at,
                description,
              }),
            },
          ]
        : [],
    };
  },
  pendingComponent: ChapterPending,
  errorComponent: ChapterError,
  notFoundComponent: ChapterNotFound,
  component: ChapterPage,
});

function ChapterPending() {
  return <div className="container mx-auto px-4 py-20 text-center text-muted-foreground">Opening the chapter…</div>;
}

function ChapterError({ reset }: { error: unknown; reset: () => void }) {
  return (
    <div className="container mx-auto max-w-xl px-4 py-20 text-center">
      <h1 className="font-display text-3xl text-glow">The chapter could not be opened</h1>
      <p className="mt-3 text-muted-foreground">Please try opening it again.</p>
      <Button className="mt-6 bg-gold-gradient text-gold-foreground" onClick={reset}>Try again</Button>
    </div>
  );
}

function ChapterNotFound() {
  return (
    <div className="container mx-auto max-w-xl px-4 py-20 text-center">
      <h1 className="font-display text-3xl text-glow">Chapter not found</h1>
      <p className="mt-3 text-muted-foreground">This chapter is not available to readers yet.</p>
      <Link to="/chapters" className="mt-6 inline-flex text-primary underline">Return to all chapters</Link>
    </div>
  );
}

function ChapterPage() {
  const { slug } = Route.useParams();
  const { user, isAdmin } = useAuth();
  const qc = useQueryClient();
  const { chapter: loadedChapter } = Route.useLoaderData();

  const { data: chapter, isLoading, isError } = useQuery({
    queryKey: ["chapter", slug],
    initialData: loadedChapter,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("chapters")
        .select("*")
        .eq("slug", slug)
        .maybeSingle();
      if (error) throw error;
      if (!data) throw notFound();
      return data;
    },
  });

  const { data: bookmark } = useQuery({
    queryKey: ["chapter-bookmark", chapter?.id, user?.id],
    enabled: !!chapter && !!user,
    queryFn: async () => {
      const { data } = await supabase
        .from("chapter_bookmarks")
        .select("id")
        .eq("chapter_id", chapter!.id)
        .eq("user_id", user!.id)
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
        .select("paragraph_index, note")
        .eq("chapter_id", chapter!.id)
        .eq("user_id", user!.id);
      return data ?? [];
    },
  });

  const { data: comments } = useQuery({
    queryKey: ["comments", chapter?.id],
    enabled: !!chapter && !!user,
    queryFn: async () => {
      const { data } = await supabase
        .from("comments")
        .select("id, body, user_id, paragraph_index, created_at, profiles:user_id(username, display_name)")
        .eq("chapter_id", chapter!.id)
        .order("created_at", { ascending: false });
      return data ?? [];
    },
  });

  const fetchStats = useServerFn(getChapterRatingStats);
  const { data: myRating } = useQuery({
    queryKey: ["chapter-rating", chapter?.id, user?.id],
    enabled: !!chapter && !!user,
    queryFn: async () => {
      const { data } = await supabase.rpc("my_chapter_rating", { _chapter_id: chapter!.id });
      return data == null ? null : { rating: data as number };
    },
  });

  const { data: ratingStats } = useQuery({
    queryKey: ["chapter-rating-stats", chapter?.id],
    enabled: !!chapter,
    queryFn: async () => {
      return fetchStats({ data: { chapterId: chapter!.id } });
    },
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

  // Hybrid Engagement Tracker: Active reading dwell time + Scroll depth (>80%)
  const [activeSeconds, setActiveSeconds] = useState(0);
  const [hasScrolledPast80, setHasScrolledPast80] = useState(false);
  const [unlockedNotified, setUnlockedNotified] = useState(false);

  // 1. Scroll depth tracking (> 80% or content fits on single screen)
  useEffect(() => {
    const handleScroll = () => {
      const scrollHeight = document.documentElement.scrollHeight - window.innerHeight;
      if (scrollHeight <= 0) {
        setHasScrolledPast80(true);
        return;
      }
      const scrolled = window.scrollY / scrollHeight;
      if (scrolled >= 0.8) {
        setHasScrolledPast80(true);
      }
    };

    window.addEventListener("scroll", handleScroll, { passive: true });
    handleScroll();
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  // 2. Active dwell time tracking (seconds when tab is visible and focused)
  useEffect(() => {
    if (!user || !chapter) return;

    const interval = setInterval(() => {
      if (document.visibilityState === "visible") {
        setActiveSeconds((prev) => prev + 1);
      }
    }, 1000);

    return () => clearInterval(interval);
  }, [user, chapter]);

  const inscribeChapter = async () => {
    if (!user || !chapter) return;
    const currentHighest = readerProgress?.highest_unlocked_chapter ?? 0;
    if (chapter.number > currentHighest) {
      const { error } = await supabase
        .from("reader_progress")
        .upsert({
          user_id: user.id,
          highest_unlocked_chapter: chapter.number,
          last_read_chapter_id: chapter.id,
          updated_at: new Date().toISOString(),
        }, { onConflict: "user_id" });

      if (!error) {
        qc.invalidateQueries({ queryKey: ["reader-progress", user.id] });
        toast.success(`✦ Chapter ${chapter.number} inscribed into The Keeper's memory!`, {
          description: "The Keeper is now attuned to discuss this chapter with you without spoilers.",
          duration: 5000,
        });
      }
    }
  };

  // 3. Unlock trigger: Active time >= 30s (or scaled for short text) AND scrolled past 80%
  const wordCount = (chapter?.content || "").trim().split(/\s+/).filter(Boolean).length;
  const dwellTarget = Math.min(90, Math.max(10, Math.ceil(wordCount / 3)));

  useEffect(() => {
    if (!user || !chapter || unlockedNotified) return;

    if (activeSeconds >= dwellTarget && hasScrolledPast80) {
      const currentHighest = readerProgress?.highest_unlocked_chapter ?? 0;
      if (chapter.number > currentHighest) {
        setUnlockedNotified(true);
        void inscribeChapter();
      }
    }
  }, [activeSeconds, dwellTarget, hasScrolledPast80, user, chapter, readerProgress, unlockedNotified]);

  const [commentText, setCommentText] = useState("");
  const [languageCode, setLanguageCode] = useState("en");
  const [pendingLanguageCode, setPendingLanguageCode] = useState("en");

  const translationQuery = useQuery({
    queryKey: ["chapter-translation", chapter?.id, languageCode],
    enabled: !!chapter && languageCode !== "en",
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

  useEffect(() => {
    if (!chapter) return;
    const ch = supabase
      .channel(`comments-${chapter.id}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "comments", filter: `chapter_id=eq.${chapter.id}` }, () => {
        qc.invalidateQueries({ queryKey: ["comments", chapter.id] });
      })
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [chapter, qc]);

  if (isLoading) return <ChapterPending />;
  if (isError || !chapter) return <ChapterError error={new Error("Chapter request failed")} reset={() => qc.invalidateQueries({ queryKey: ["chapter", slug] })} />;

  const translation = languageCode === "en" ? null : translationQuery.data?.translation;
  const selectedLanguage = languageCode === "en" ? null : getTranslationLanguage(languageCode);
  const paragraphs = translation?.translatedParagraphs ?? chapter.content.split(/\n\n+/).map((p) => p.trim()).filter(Boolean);
  const displayTitle = translation?.translatedTitle ?? chapter.title;
  const displaySummary = translation?.translatedSummary ?? chapter.summary;
  const bookmarkedSet = new Set((lineBookmarks ?? []).map((b) => b.paragraph_index));

  const toggleChapterBookmark = async () => {
    if (!user) { toast.error("Sign in to bookmark."); return; }
    if (bookmark) {
      await supabase.from("chapter_bookmarks").delete().eq("id", bookmark.id);
    } else {
      await supabase.from("chapter_bookmarks").insert({ user_id: user.id, chapter_id: chapter.id });
    }
    qc.invalidateQueries({ queryKey: ["chapter-bookmark", chapter.id, user.id] });
  };

  const toggleLineBookmark = async (idx: number) => {
    if (!user) { toast.error("Sign in to bookmark."); return; }
    if (bookmarkedSet.has(idx)) {
      await supabase.from("line_bookmarks").delete().eq("user_id", user.id).eq("chapter_id", chapter.id).eq("paragraph_index", idx);
    } else {
      await supabase.from("line_bookmarks").insert({ user_id: user.id, chapter_id: chapter.id, paragraph_index: idx });
    }
    qc.invalidateQueries({ queryKey: ["line-bookmarks", chapter.id, user.id] });
  };

  const rateChapter = async (stars: number) => {
    if (!user) { toast.error("Sign in to rate."); return; }
    const { error } = await supabase.from("chapter_ratings").upsert(
      { user_id: user.id, chapter_id: chapter.id, rating: stars },
      { onConflict: "chapter_id,user_id" }
    );
    if (error) { toast.error(error.message); return; }
    qc.invalidateQueries({ queryKey: ["chapter-rating", chapter.id, user.id] });
    qc.invalidateQueries({ queryKey: ["chapter-rating-stats", chapter.id] });
    qc.invalidateQueries({ queryKey: ["chapter-ratings", "all"] });
  };

  const postComment = async () => {
    if (!user) { toast.error("Sign in to comment."); return; }
    if (!commentText.trim()) return;
    const { error } = await supabase.from("comments").insert({ chapter_id: chapter.id, user_id: user.id, body: commentText.trim() });
    if (error) { toast.error(error.message); return; }
    setCommentText("");
  };

  const deleteComment = async (id: string) => {
    const { error } = await supabase.from("comments").delete().eq("id", id);
    if (error) { toast.error(error.message); return; }
    qc.invalidateQueries({ queryKey: ["comments", chapter.id] });
  };

  return (
    <article className="container mx-auto px-4 py-16 max-w-3xl">
      <Link to="/chapters" className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-primary mb-8 font-sans">
        <ArrowLeft className="h-4 w-4" /> All chapters
      </Link>

      <header className="text-center mb-12 pb-12 border-b border-border/40">
        <p className="font-sans text-xs tracking-[0.4em] uppercase text-primary mb-4">Chapter {chapter.number}</p>
        <h1 className="font-display text-3xl sm:text-4xl md:text-6xl text-glow mb-6">{displayTitle}</h1>
        {displaySummary && <p className="font-body italic text-muted-foreground text-lg max-w-xl mx-auto">{displaySummary}</p>}
        <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
          {user ? (
            chapter.number <= (readerProgress?.highest_unlocked_chapter ?? 0) ? (
              <div className="flex items-center gap-2">
                <Badge variant="outline" className="border-primary/40 text-primary text-xs py-1 px-3 bg-primary/5 font-sans">
                  ✦ Inscribed in The Keeper's Memory
                </Badge>
                <Link
                  to="/watcher"
                  className="inline-flex items-center gap-1 text-xs text-primary/80 hover:text-primary underline font-sans"
                >
                  <Sparkles className="h-3 w-3" />
                  Converse with The Keeper →
                </Link>
              </div>
            ) : (
              <div className="flex flex-wrap items-center justify-center gap-2">
                <Badge variant="outline" className="border-border text-muted-foreground text-xs py-1 px-3 bg-muted/40 font-sans">
                  Reading Chapter: {Math.min(dwellTarget, activeSeconds)}s / {dwellTarget}s {hasScrolledPast80 ? "• Scrolled" : ""}
                </Badge>
                <Button
                  size="sm"
                  variant="outline"
                  className="h-7 text-xs border-primary/50 text-primary hover:bg-primary/10"
                  onClick={() => void inscribeChapter()}
                >
                  <Sparkles className="h-3 w-3 mr-1" />
                  Inscribe to Keeper Now
                </Button>
              </div>
            )
          ) : (
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <span>Sign in to unlock The Keeper's memory for this chapter:</span>
              <Link to="/auth" className="text-primary hover:underline font-medium">
                Sign In →
              </Link>
            </div>
          )}
        </div>
        <section className="mx-auto mt-8 max-w-xl border border-primary/30 bg-card/50 p-5 text-left shadow-arcane" aria-labelledby="chapter-translation-heading">
          <div className="mb-4 flex items-start gap-3">
            <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center border border-primary/40 bg-primary/10 text-primary">
              <Languages className="h-4 w-4" aria-hidden="true" />
            </div>
            <div>
              <h2 id="chapter-translation-heading" className="font-display text-xl">Translate this chapter</h2>
              <p className="mt-1 text-sm text-muted-foreground">Read the complete chapter in the language you choose. Paragraph order and bookmarks stay aligned with the English original.</p>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
            <div>
              <label htmlFor="chapter-language" className="mb-2 block font-sans text-xs uppercase tracking-widest text-muted-foreground">Language</label>
              <Select value={pendingLanguageCode} onValueChange={setPendingLanguageCode}>
                <SelectTrigger id="chapter-language" aria-label="Choose chapter language">
                  <SelectValue placeholder="Choose a language" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="en">English · Original</SelectItem>
                  {translationGroups.map((group) => (
                    <SelectGroup key={group}>
                      <SelectLabel>{group}</SelectLabel>
                      {TRANSLATION_LANGUAGES.filter((language) => language.group === group).map((language) => (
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
              Translate chapter
            </Button>
          </div>

          <div className="mt-4 min-h-6 text-sm" aria-live="polite">
            {pendingLanguageCode !== languageCode && pendingLanguageCode !== "en" && !translationQuery.isFetching && (
              <p className="text-muted-foreground">Choose “Translate chapter” to load the full {getTranslationLanguage(pendingLanguageCode)?.name ?? "chapter"} edition.</p>
            )}
            {translationQuery.isFetching && (
              <p className="flex items-center gap-2 text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin text-primary" /> Translating the entire chapter…</p>
            )}
            {translationQuery.error instanceof Error && !translationQuery.isFetching && (
              <div className="flex flex-wrap items-center justify-between gap-2 text-destructive" role="alert">
                <span>{translationQuery.error.message}</span>
                <Button variant="outline" size="sm" onClick={() => translationQuery.refetch()} className="border-destructive/40 text-destructive hover:bg-destructive/10">
                  <RefreshCw className="mr-2 h-3.5 w-3.5" /> Try again
                </Button>
              </div>
            )}
            {languageCode === "en" && pendingLanguageCode === "en" && (
              <p className="text-muted-foreground">English original</p>
            )}
            {translation && !translationQuery.isFetching && languageCode !== "en" && (
              <div className="flex flex-wrap items-center justify-between gap-2 text-muted-foreground">
                <span>{translationQuery.data?.reviewed ? "Author-reviewed translation." : "AI translation · English remains available."}</span>
                <Button variant="link" size="sm" onClick={() => { setPendingLanguageCode("en"); setLanguageCode("en"); }} className="h-auto p-0 text-primary">
                  View English
                </Button>
              </div>
            )}
          </div>
        </section>
        <Button onClick={toggleChapterBookmark} variant="outline" size="sm" className="mt-6 border-primary/40">
          {bookmark ? <><BookmarkCheck className="h-4 w-4 mr-2 text-primary" /> Bookmarked</> : <><Bookmark className="h-4 w-4 mr-2" /> Bookmark chapter</>}
        </Button>
        <div className="mt-6 flex items-center justify-center gap-1">
          {[1, 2, 3, 4, 5].map((s) => (
            <button key={s} onClick={() => rateChapter(s)} aria-label={`Rate ${s} stars`}
              className="p-1.5 text-primary/70 hover:text-primary transition-colors">
              <Star className={`h-5 w-5 ${(myRating?.rating ?? 0) >= s ? "fill-current text-primary" : ""}`} />
            </button>
          ))}
        </div>
        {ratingStats && (
          <p className="mt-3 font-sans text-xs tracking-widest uppercase text-muted-foreground">
            {ratingStats.count > 0
              ? <>Average <span className="text-primary">{ratingStats.avg.toFixed(1)}</span> / 5 · {ratingStats.count} rating{ratingStats.count === 1 ? "" : "s"}</>
              : <>No ratings yet — be the first</>}
          </p>
        )}
      </header>

      <div className="prose-like space-y-6 font-body text-lg leading-[1.85]" dir={selectedLanguage?.dir ?? "ltr"}>
        {paragraphs.map((p, i) => {
          const marked = bookmarkedSet.has(i);
          return (
            <div key={i} className="group relative flex items-start gap-2 md:block">
              <p className={`flex-1 ${marked ? "border-l-2 border-primary pl-3 sm:pl-4" : "pl-3 sm:pl-4 border-l-2 border-transparent"}`}>{p}</p>
              <button
                onClick={() => toggleLineBookmark(i)}
                className={`shrink-0 p-1.5 mt-0.5 md:p-0 md:mt-0 md:absolute md:-left-8 md:top-1 transition-opacity text-muted-foreground hover:text-primary focus-visible:opacity-100 ${
                  marked ? "opacity-100 text-primary" : "opacity-60 md:opacity-0 md:group-hover:opacity-100"
                }`}
                aria-label="Bookmark this passage"
              >
                {marked ? <BookmarkCheck className="h-4 w-4 text-primary" /> : <Bookmark className="h-4 w-4" />}
              </button>
            </div>
          );
        })}
      </div>

      <ChapterReactions
        chapterId={chapter.id}
        chapterNumber={chapter.number}
        myRating={myRating?.rating ?? null}
        ratingStats={ratingStats}
        onRate={rateChapter}
      />

      <section className="mt-16 pt-12 border-t border-border/40">
        <h2 className="font-display text-3xl mb-6 flex items-center gap-3">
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
            <Button onClick={postComment} className="mt-3 bg-gold-gradient text-gold-foreground font-sans" size="sm">Send into the dark</Button>
          </div>
        ) : (
          <p className="mb-8 text-muted-foreground"><Link to="/auth" search={{ next: `/chapters/${encodeURIComponent(slug)}` }} className="text-primary underline">Sign in</Link> to read or leave a whisper.</p>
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
              {(user && (user.id === c.user_id || isAdmin)) && (
                <button
                  onClick={() => deleteComment(c.id)}
                  className="p-1.5 opacity-80 md:opacity-0 md:group-hover:opacity-100 focus-visible:opacity-100 transition-opacity text-muted-foreground hover:text-destructive shrink-0"
                  aria-label="Delete comment"
                  title={isAdmin && user.id !== c.user_id ? "Delete (admin)" : "Delete"}
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              )}
            </div>
          ))}
          {!user && <p className="text-muted-foreground italic">Sign in to read the conversation and leave a whisper.</p>}
          {user && comments && comments.length === 0 && <p className="text-muted-foreground italic">No whispers yet. Be the first.</p>}
        </div>
      </section>
    </article>
  );
}