export type ReaderFontSize = "sm" | "md" | "lg" | "xl";
export type ReaderLineSpacing = "cozy" | "relaxed" | "airy";
export type ReaderFontFamily = "serif" | "sans";

export type ReaderPreferences = {
  fontSize: ReaderFontSize;
  lineSpacing: ReaderLineSpacing;
  fontFamily: ReaderFontFamily;
  ambientParticles: boolean;
  batterySaver: boolean;
};

export const DEFAULT_READER_PREFERENCES: ReaderPreferences = {
  fontSize: "md",
  lineSpacing: "relaxed",
  fontFamily: "serif",
  ambientParticles: true,
  batterySaver: false,
};

export const READER_PREFS_KEY = "ttc_reader_prefs_v1";
export const LAST_READ_KEY_PREFIX = "ttc_last_read_";
export const READING_STREAK_KEY = "ttc_reading_streak_v1";

export const QUICK_REACTIONS = [
  { emoji: "🔥", label: "Thrilling" },
  { emoji: "😮", label: "Plot twist" },
  { emoji: "🥹", label: "Emotional" },
  { emoji: "💡", label: "Deep lore" },
  { emoji: "✨", label: "Masterpiece" },
] as const;

export const FONT_SIZE_CLASSES: Record<ReaderFontSize, string> = {
  sm: "text-base md:text-lg",
  md: "text-lg md:text-xl",
  lg: "text-xl md:text-2xl",
  xl: "text-2xl md:text-[1.65rem]",
};

export const LINE_SPACING_CLASSES: Record<ReaderLineSpacing, string> = {
  cozy: "leading-normal",
  relaxed: "leading-relaxed",
  airy: "leading-[2.1]",
};

export function normalizeReaderPreferences(raw: unknown): ReaderPreferences {
  const input = (raw && typeof raw === "object" ? raw : {}) as Partial<ReaderPreferences>;
  const fontSize: ReaderFontSize =
    input.fontSize === "sm" ||
    input.fontSize === "md" ||
    input.fontSize === "lg" ||
    input.fontSize === "xl"
      ? input.fontSize
      : DEFAULT_READER_PREFERENCES.fontSize;
  const lineSpacing: ReaderLineSpacing =
    input.lineSpacing === "cozy" || input.lineSpacing === "relaxed" || input.lineSpacing === "airy"
      ? input.lineSpacing
      : DEFAULT_READER_PREFERENCES.lineSpacing;
  const fontFamily: ReaderFontFamily =
    input.fontFamily === "sans" || input.fontFamily === "serif"
      ? input.fontFamily
      : DEFAULT_READER_PREFERENCES.fontFamily;

  return {
    fontSize,
    lineSpacing,
    fontFamily,
    ambientParticles:
      typeof input.ambientParticles === "boolean"
        ? input.ambientParticles
        : DEFAULT_READER_PREFERENCES.ambientParticles,
    batterySaver:
      typeof input.batterySaver === "boolean"
        ? input.batterySaver
        : DEFAULT_READER_PREFERENCES.batterySaver,
  };
}

export function loadReaderPreferences(): ReaderPreferences {
  if (typeof window === "undefined") return DEFAULT_READER_PREFERENCES;
  try {
    const raw = window.localStorage.getItem(READER_PREFS_KEY);
    return raw ? normalizeReaderPreferences(JSON.parse(raw)) : DEFAULT_READER_PREFERENCES;
  } catch {
    return DEFAULT_READER_PREFERENCES;
  }
}

export function saveReaderPreferences(prefs: ReaderPreferences): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(READER_PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage quota errors
  }
}

export function estimateReadingStats(
  text: string,
  wordsPerMinute = 220,
): {
  words: number;
  minutes: number;
  label: string;
} {
  const cleaned = text.trim();
  if (!cleaned) return { words: 0, minutes: 1, label: "~1 min read · 0 words" };
  const words = cleaned.split(/\s+/).filter(Boolean).length;
  const minutes = Math.max(1, Math.ceil(words / Math.max(100, wordsPerMinute)));
  return {
    words,
    minutes,
    label: `~${minutes} min read · ${words.toLocaleString()} words`,
  };
}

export type LastReadEntry = {
  roomSlug: string;
  chapterSlug: string;
  chapterNumber: number;
  chapterTitle: string;
  updatedAt: string;
};

export function saveLastRead(entry: Omit<LastReadEntry, "updatedAt">): void {
  if (typeof window === "undefined") return;
  try {
    const payload: LastReadEntry = { ...entry, updatedAt: new Date().toISOString() };
    window.localStorage.setItem(
      `${LAST_READ_KEY_PREFIX}${entry.roomSlug}`,
      JSON.stringify(payload),
    );
  } catch {
    // Ignore storage quota errors
  }
}

export function getLastRead(roomSlug: string): LastReadEntry | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(`${LAST_READ_KEY_PREFIX}${roomSlug}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<LastReadEntry>;
    if (!parsed.chapterSlug || typeof parsed.chapterNumber !== "number" || !parsed.chapterTitle) {
      return null;
    }
    return {
      roomSlug: parsed.roomSlug || roomSlug,
      chapterSlug: parsed.chapterSlug,
      chapterNumber: parsed.chapterNumber,
      chapterTitle: parsed.chapterTitle,
      updatedAt: parsed.updatedAt || "",
    };
  } catch {
    return null;
  }
}

export function formatShareQuote(
  paragraph: string,
  chapterTitle: string,
  chapterNumber: number,
  sanctuaryTitle: string,
): string {
  const snippet = paragraph.trim().slice(0, 320);
  const ellipsis = paragraph.trim().length > 320 ? "…" : "";
  return `“${snippet}${ellipsis}”\n— ${sanctuaryTitle}, Chapter ${chapterNumber}: ${chapterTitle}`;
}

export function aggregateChapterReactions(
  comments: ReadonlyArray<{ body: string }> | null | undefined,
): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const r of QUICK_REACTIONS) counts[r.label] = 0;
  if (!comments) return counts;

  for (const c of comments) {
    const body = (c.body ?? "").trim();
    for (const r of QUICK_REACTIONS) {
      if (body === `${r.emoji} ${r.label}`) {
        counts[r.label] = (counts[r.label] ?? 0) + 1;
        break;
      }
    }
  }
  return counts;
}

export type ReadingStreakState = {
  count: number;
  lastDate: string;
};

function toDayKey(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, "0");
  const d = String(date.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function daysBetween(olderKey: string, newerKey: string): number {
  const a = Date.parse(`${olderKey}T00:00:00.000Z`);
  const b = Date.parse(`${newerKey}T00:00:00.000Z`);
  if (Number.isNaN(a) || Number.isNaN(b)) return 999;
  return Math.round((b - a) / (24 * 60 * 60 * 1000));
}

export function computeNextStreak(
  prev: ReadingStreakState | null,
  now = new Date(),
): ReadingStreakState {
  const today = toDayKey(now);
  if (!prev || !prev.lastDate) return { count: 1, lastDate: today };
  const diff = daysBetween(prev.lastDate, today);
  if (diff <= 0) return { count: Math.max(1, prev.count), lastDate: prev.lastDate };
  if (diff === 1) return { count: prev.count + 1, lastDate: today };
  return { count: 1, lastDate: today };
}

export function recordDailyRead(now = new Date()): ReadingStreakState {
  const fallback = computeNextStreak(null, now);
  if (typeof window === "undefined") return fallback;
  try {
    const raw = window.localStorage.getItem(READING_STREAK_KEY);
    const prev = raw ? (JSON.parse(raw) as ReadingStreakState) : null;
    const next = computeNextStreak(prev, now);
    window.localStorage.setItem(READING_STREAK_KEY, JSON.stringify(next));
    return next;
  } catch {
    return fallback;
  }
}

export function getReadingStreak(now = new Date()): number {
  if (typeof window === "undefined") return 0;
  try {
    const raw = window.localStorage.getItem(READING_STREAK_KEY);
    if (!raw) return 0;
    const prev = JSON.parse(raw) as ReadingStreakState;
    if (!prev?.lastDate || typeof prev.count !== "number") return 0;
    return daysBetween(prev.lastDate, toDayKey(now)) <= 1 ? prev.count : 0;
  } catch {
    return 0;
  }
}

export function buildSanctuaryInviteText(
  sanctuaryTitle: string,
  authorName: string,
  url: string,
): string {
  return `Enter "${sanctuaryTitle}" by ${authorName} on Truth Chronicles Reader:\n${url}`;
}
