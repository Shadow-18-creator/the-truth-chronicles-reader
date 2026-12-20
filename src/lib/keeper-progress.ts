export const MIN_READING_DURATION_SECONDS = 30;
export const MIN_SCROLL_INTERVALS = 3;
export const MIN_INTERVAL_GAP_MS = 8000;
export const MIN_SCROLL_PERCENT = 85;
export const MAX_HEARTBEAT_DELTA_SECONDS = 60;

export const KEEPER_VISITOR_STORAGE_KEY = "truth_chronicles_keeper_visitor_id";
export const KEEPER_PROGRESS_TOKEN_STORAGE_KEY = "truth_chronicles_keeper_progress_token";

let progressTokenInitialization: Promise<string | null> | null = null;

/** Reads the opaque, server-signed progress identity stored for this browser. */
export function getKeeperProgressToken(): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage.getItem(KEEPER_PROGRESS_TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

/** Persists only a signed progress token returned by the server, never a caller-chosen UUID. */
export function rememberKeeperProgressToken(value: unknown): void {
  if (typeof window === "undefined" || typeof value !== "string" || value.length > 200) return;
  try {
    window.localStorage.setItem(KEEPER_PROGRESS_TOKEN_STORAGE_KEY, value);
  } catch {
    // Ignore storage quota / privacy mode errors.
  }
}

/** Gets a signed guest identity before progress is written, sharing concurrent page requests. */
export async function ensureKeeperProgressToken(
  roomSlug: string,
  accessToken?: string,
): Promise<string | null> {
  if (accessToken) return null;
  const existing = getKeeperProgressToken();
  if (existing) return existing;
  if (typeof window === "undefined") return null;
  if (!progressTokenInitialization) {
    progressTokenInitialization = (async () => {
      try {
        const response = await fetch(
          `/api/keeper/progress?roomSlug=${encodeURIComponent(roomSlug)}`,
        );
        if (!response.ok) return null;
        const payload = (await response.json()) as { progressToken?: unknown };
        rememberKeeperProgressToken(payload.progressToken);
        return getKeeperProgressToken();
      } catch {
        return null;
      }
    })().finally(() => {
      progressTokenInitialization = null;
    });
  }
  return progressTokenInitialization;
}

export interface ReadingProgressState {
  elapsedSeconds: number;
  scrollIntervals: number;
  maxScrollPercent: number;
  lastHeartbeatAtMs: number;
  completedAt: string | null;
}

export interface ReadingProgressUpdate {
  /** Advisory scroll depth reported by the client (0–100). */
  scrollPercent: number;
  /** Advisory elapsed seconds reported by the client — ignored in favor of server timestamps. */
  elapsedDeltaSeconds?: number;
  /** Server-anchored timestamp in milliseconds (`Date.now()`). */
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

export interface ReaderChapterActivity {
  chapterNumber: number;
  elapsedSeconds: number;
  scrollIntervals: number;
  maxScrollPercent: number;
  completed: boolean;
  completedAt: string | null;
}

export interface ReaderActivitySummary {
  completedChapters: number[];
  totalReadingSeconds: number;
  totalScrollIntervals: number;
  chapters: ReaderChapterActivity[];
}

/** Formats reading duration in seconds into a compact human-readable label (e.g. "45s", "2m 15s"). */
export function formatReadingDuration(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  if (safe < 60) return `${safe}s`;
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const seconds = safe % 60;
  if (hours > 0) return `${hours}h ${minutes}m`;
  return seconds > 0 ? `${minutes}m ${seconds}s` : `${minutes}m`;
}

/**
 * Evaluates whether a reader has completed a chapter for Keeper spoiler-protection:
 * 1) Total server-measured elapsed duration (>= 30s), capped at `MAX_HEARTBEAT_DELTA_SECONDS` per heartbeat
 * 2) Multiple time-spaced server checkpoints (>= 3 checkpoints >= 8s apart)
 * 3) Advisory scroll depth reaching near the end of the chapter (>= 85%)
 *
 * Client-reported `elapsedDeltaSeconds` is treated as advisory only; elapsed time is anchored
 * strictly to server wall-clock deltas between `prev.lastHeartbeatAtMs` and `update.nowMs`.
 * The first heartbeat registers a checkpoint at `0s` elapsed so instant jumps never unlock a chapter.
 */
export function evaluateReadingProgress(
  prev: ReadingProgressState,
  update: ReadingProgressUpdate,
): ReadingProgressEvaluation {
  const clampedScroll = Math.max(0, Math.min(100, Math.round(update.scrollPercent)));

  const serverElapsedDelta =
    prev.lastHeartbeatAtMs > 0
      ? Math.max(
          0,
          Math.min(
            MAX_HEARTBEAT_DELTA_SECONDS,
            Math.floor((update.nowMs - prev.lastHeartbeatAtMs) / 1000),
          ),
        )
      : 0;

  const elapsedSeconds = prev.elapsedSeconds + serverElapsedDelta;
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
