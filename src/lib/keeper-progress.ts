export const MIN_READING_DURATION_SECONDS = 30;
export const MIN_SCROLL_INTERVALS = 3;
export const MIN_INTERVAL_GAP_MS = 8000;
export const MIN_SCROLL_PERCENT = 85;
export const MAX_HEARTBEAT_DELTA_SECONDS = 60;

export const KEEPER_VISITOR_STORAGE_KEY = "truth_chronicles_keeper_visitor_id";

export interface ReadingProgressState {
  elapsedSeconds: number;
  scrollIntervals: number;
  maxScrollPercent: number;
  lastHeartbeatAtMs: number;
  completedAt: string | null;
}

export interface ReadingProgressUpdate {
  scrollPercent: number;
  elapsedDeltaSeconds: number;
  nowMs: number;
}

export interface ReadingProgressEvaluation {
  elapsedSeconds: number;
  scrollIntervals: number;
  maxScrollPercent: number;
  completed: boolean;
  newlyCompleted: boolean;
  completedAt: string | null;
}

/**
 * Evaluates whether a reader has genuinely read a chapter based on:
 * 1) Total active reading duration (>= 30s)
 * 2) Multiple time-spaced scroll/reading intervals (>= 3 checkpoints >= 8s apart)
 * 3) Reaching near the end of the chapter (>= 85% scroll depth)
 *
 * Instant scrolling from top to bottom in one jump will NOT satisfy condition (1) or (2).
 */
export function evaluateReadingProgress(
  prev: ReadingProgressState,
  update: ReadingProgressUpdate,
): ReadingProgressEvaluation {
  const clampedScroll = Math.max(0, Math.min(100, Math.round(update.scrollPercent)));
  const clientDelta = Math.max(
    0,
    Math.min(MAX_HEARTBEAT_DELTA_SECONDS, Math.round(update.elapsedDeltaSeconds)),
  );
  // Server-side wall-clock validation: never trust client-reported elapsed time
  // beyond the actual time elapsed since the last server-recorded heartbeat.
  const serverDeltaCap =
    prev.lastHeartbeatAtMs > 0
      ? Math.max(0, Math.floor((update.nowMs - prev.lastHeartbeatAtMs) / 1000))
      : 10;
  const clampedDelta = Math.min(clientDelta, serverDeltaCap);

  const elapsedSeconds = prev.elapsedSeconds + clampedDelta;
  const maxScrollPercent = Math.max(prev.maxScrollPercent, clampedScroll);

  const gapMs =
    prev.lastHeartbeatAtMs > 0 ? update.nowMs - prev.lastHeartbeatAtMs : MIN_INTERVAL_GAP_MS;
  const progressedScroll =
    clampedScroll > prev.maxScrollPercent || clampedScroll >= MIN_SCROLL_PERCENT;
  const shouldCountInterval =
    prev.scrollIntervals === 0 || (gapMs >= MIN_INTERVAL_GAP_MS && progressedScroll);

  const scrollIntervals = shouldCountInterval ? prev.scrollIntervals + 1 : prev.scrollIntervals;

  const meetsCriteria =
    elapsedSeconds >= MIN_READING_DURATION_SECONDS &&
    scrollIntervals >= MIN_SCROLL_INTERVALS &&
    maxScrollPercent >= MIN_SCROLL_PERCENT;

  const alreadyCompleted = Boolean(prev.completedAt);
  const completed = alreadyCompleted || meetsCriteria;
  const newlyCompleted = !alreadyCompleted && meetsCriteria;
  const completedAt =
    prev.completedAt ?? (meetsCriteria ? new Date(update.nowMs).toISOString() : null);

  return {
    elapsedSeconds,
    scrollIntervals,
    maxScrollPercent,
    completed,
    newlyCompleted,
    completedAt,
  };
}

/**
 * Filters published chapters to only those finished by the current reader,
 * ensuring The Keeper gives personalized, spoiler-safe answers per reader.
 */
export function filterChaptersForReader<T extends { number: number }>(
  chapters: readonly T[],
  completedChapterNumbers: ReadonlySet<number>,
): T[] {
  if (completedChapterNumbers.size === 0) return [];
  return chapters.filter((ch) => completedChapterNumbers.has(ch.number));
}

/**
 * Client-side helper to get or create a persistent anonymous visitor UUID
 * so guest readers also maintain separate Keeper reading memory.
 */
export function getOrCreateKeeperVisitorId(): string | null {
  if (typeof window === "undefined") return null;
  try {
    const existing = window.localStorage.getItem(KEEPER_VISITOR_STORAGE_KEY);
    if (existing && /^[0-9a-f-]{36}$/i.test(existing)) {
      return existing;
    }
    // Migrate legacy key used by /watcher if present
    const legacy = window.localStorage.getItem("keeper-visitor-id");
    if (legacy && /^[0-9a-f-]{36}$/i.test(legacy)) {
      window.localStorage.setItem(KEEPER_VISITOR_STORAGE_KEY, legacy);
      return legacy;
    }
    const generated = crypto.randomUUID();
    window.localStorage.setItem(KEEPER_VISITOR_STORAGE_KEY, generated);
    return generated;
  } catch {
    return null;
  }
}
