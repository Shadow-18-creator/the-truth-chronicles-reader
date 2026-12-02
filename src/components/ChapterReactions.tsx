import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Star } from "lucide-react";
import { toast } from "sonner";
import {
  CHAPTER_REACTIONS,
  createEmptyReactionCounts,
  type ChapterReactionSummary,
  type ReactionKey,
} from "@/lib/chapter-reactions";
import {
  getChapterReactionIdentity,
  getChapterReactions,
  toggleChapterReaction,
} from "@/lib/chapter.functions";

const VISITOR_STORAGE_KEY = "ttc_reader_reaction_token";

interface ChapterReactionsProps {
  chapterId: string;
  chapterNumber: number;
  myRating: number | null;
  ratingStats?: { count: number; avg: number };
  onRate: (stars: number) => void;
}

/**
 * End-of-chapter engagement bar combining 1-5 star ratings with instant,
 * live-counted mood reaction pills (Chilling, Heartbreaking, Plot Twist, Fire).
 */
export function ChapterReactions({
  chapterId,
  chapterNumber,
  myRating,
  ratingStats,
  onRate,
}: ChapterReactionsProps) {
  const qc = useQueryClient();
  const createIdentity = useServerFn(getChapterReactionIdentity);
  const fetchReactions = useServerFn(getChapterReactions);
  const toggleReaction = useServerFn(toggleChapterReaction);

  const [identity, setIdentity] = useState<{ actorId: string; token: string } | null>(null);
  const [pendingKey, setPendingKey] = useState<ReactionKey | null>(null);

  useEffect(() => {
    let active = true;
    let storedToken: string | undefined;
    try {
      storedToken = localStorage.getItem(VISITOR_STORAGE_KEY) ?? undefined;
    } catch {
      storedToken = undefined;
    }

    void createIdentity({ data: storedToken ? { token: storedToken } : {} })
      .then((nextIdentity) => {
        if (!active) return;
        try {
          localStorage.setItem(VISITOR_STORAGE_KEY, nextIdentity.token);
        } catch {
          // The signed identity remains usable for this page session.
        }
        setIdentity(nextIdentity);
      })
      .catch(() => {
        if (active) toast.error("Could not prepare your chapter reaction.");
      });

    return () => {
      active = false;
    };
  }, [createIdentity]);

  const actorId = identity?.actorId ?? "";
  const actorToken = identity?.token ?? "";

  const queryKey = ["chapter-reactions", chapterId, actorId];

  const { data } = useQuery({
    queryKey,
    enabled: Boolean(chapterId && actorToken),
    refetchInterval: 30_000,
    queryFn: () => fetchReactions({ data: { chapterId, actorToken } }),
  });

  const counts = data?.counts ?? createEmptyReactionCounts();
  const userReactions = new Set<ReactionKey>(data?.userReactions ?? []);

  const handleToggle = async (key: ReactionKey) => {
    if (!actorToken || pendingKey === key) return;

    const previous = qc.getQueryData<ChapterReactionSummary>(queryKey) ?? {
      counts: { ...counts },
      userReactions: Array.from(userReactions),
    };

    const wasSelected = previous.userReactions.includes(key);
    const nextUserReactions = wasSelected
      ? previous.userReactions.filter((r) => r !== key)
      : [...previous.userReactions, key];

    const optimistic: ChapterReactionSummary = {
      counts: {
        ...previous.counts,
        [key]: Math.max(0, (previous.counts[key] ?? 0) + (wasSelected ? -1 : 1)),
      },
      userReactions: nextUserReactions,
    };

    qc.setQueryData(queryKey, optimistic);
    setPendingKey(key);

    try {
      const updated = await toggleReaction({
        data: { chapterId, reaction: key, actorToken },
      });
      qc.setQueryData(queryKey, updated);
    } catch (err) {
      qc.setQueryData(queryKey, previous);
      toast.error(err instanceof Error ? err.message : "Could not save your reaction.");
    } finally {
      setPendingKey(null);
    }
  };

  const totalReactions = Object.values(counts).reduce((sum, n) => sum + n, 0);

  return (
    <section
      aria-label="Chapter rating and mood reactions"
      className="mt-14 rounded-xl border border-primary/25 bg-card/50 p-5 sm:p-6 text-center shadow-arcane space-y-6"
    >
      {/* Quick Mood Reactions */}
      <div>
        <p className="font-sans text-xs uppercase tracking-[0.25em] text-primary mb-1.5">
          How did Chapter {chapterNumber} leave you?
        </p>
        <p className="text-xs text-muted-foreground font-body italic mb-4">
          Tap a mood to react{totalReactions > 0 ? ` · ${totalReactions} reader reaction${totalReactions === 1 ? "" : "s"}` : ""}
        </p>

        <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center justify-center gap-2.5">
          {CHAPTER_REACTIONS.map((reaction) => {
            const active = userReactions.has(reaction.key);
            const count = counts[reaction.key] ?? 0;
            return (
              <button
                key={reaction.key}
                type="button"
                onClick={() => void handleToggle(reaction.key)}
                aria-pressed={active}
                className={`inline-flex items-center justify-center gap-2 rounded-full border px-4 py-2.5 text-sm font-sans transition-all active:scale-95 ${
                  active
                    ? "border-primary bg-primary/15 text-primary shadow-[0_0_16px_rgba(212,175,55,0.22)] font-medium"
                    : "border-border/60 bg-background/40 text-muted-foreground hover:border-primary/40 hover:text-foreground"
                }`}
              >
                <span className="text-base leading-none" aria-hidden="true">
                  {reaction.emoji}
                </span>
                <span>{reaction.label}</span>
                <span
                  className={`ml-0.5 rounded-full px-1.5 py-0.5 text-[11px] tabular-nums ${
                    active ? "bg-primary/20 text-primary" : "bg-muted/60 text-muted-foreground"
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Synced 1-5 Star Rating at Chapter End */}
      <div className="pt-5 border-t border-border/40">
        <p className="font-sans text-[11px] uppercase tracking-[0.25em] text-muted-foreground mb-2">
          Rate this chapter
        </p>
        <div className="flex items-center justify-center gap-1">
          {[1, 2, 3, 4, 5].map((stars) => (
            <button
              key={stars}
              type="button"
              onClick={() => onRate(stars)}
              aria-label={`Rate ${stars} stars`}
              className="p-1.5 text-primary/70 hover:text-primary transition-transform active:scale-90"
            >
              <Star className={`h-5 w-5 ${(myRating ?? 0) >= stars ? "fill-current text-primary" : ""}`} />
            </button>
          ))}
        </div>
        {ratingStats && (
          <p className="mt-2 font-sans text-xs tracking-widest uppercase text-muted-foreground">
            {ratingStats.count > 0 ? (
              <>
                Average <span className="text-primary">{ratingStats.avg.toFixed(1)}</span> / 5 ·{" "}
                {ratingStats.count} rating{ratingStats.count === 1 ? "" : "s"}
              </>
            ) : (
              <>No ratings yet — be the first</>
            )}
          </p>
        )}
      </div>
    </section>
  );
}
