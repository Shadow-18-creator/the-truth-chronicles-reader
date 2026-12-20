import { createFileRoute, Link, useParams } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { fetchRoomBySlug } from "@/lib/rooms";
import { getRoomChapter, getRoomChapters } from "@/lib/room-data.functions";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Bookmark, ArrowLeft, ArrowRight, Eye, Share2, Check } from "lucide-react";
import { useState } from "react";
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
  const fetchChapters = useServerFn(getRoomChapters);
  const fetchChapter = useServerFn(getRoomChapter);

  const [bookmarked, setBookmarked] = useState(false);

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

  const handleBookmark = () => {
    setBookmarked(!bookmarked);
    toast.success(bookmarked ? "Bookmark removed." : "Chapter bookmarked in your seeker ledger.");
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
              variant={bookmarked ? "default" : "outline"}
              onClick={handleBookmark}
              className={`text-xs ${bookmarked ? "bg-gold-gradient text-gold-foreground" : ""}`}
            >
              <Bookmark className="h-3.5 w-3.5 mr-1" /> {bookmarked ? "Bookmarked" : "Bookmark"}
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
        </div>
      </div>

      {/* Chapter Written Text Content */}
      <div className="space-y-6 font-body text-lg md:text-xl leading-relaxed text-foreground/90 selection:bg-primary/20">
        {paragraphs.map((p, idx) => (
          <p key={idx} className="indent-6 sm:indent-8">
            {p}
          </p>
        ))}
      </div>

      {/* Post-Reading Section: Speak to The Keeper */}
      <div className="mt-16 p-6 rounded-2xl border border-primary/40 bg-gradient-to-r from-card/80 via-primary/5 to-card/80 text-center space-y-3">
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
