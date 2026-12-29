import { describe, expect, it } from "vitest";
import {
  aggregateChapterReactions,
  buildSanctuaryInviteText,
  computeNextStreak,
  DEFAULT_READER_PREFERENCES,
  estimateReadingStats,
  formatShareQuote,
  normalizeReaderPreferences,
  QUICK_REACTIONS,
} from "@/lib/reader-experience";

describe("Reader Experience Utilities", () => {
  it("normalizes reader preferences safely with defaults", () => {
    expect(normalizeReaderPreferences(null)).toEqual(DEFAULT_READER_PREFERENCES);
    expect(
      normalizeReaderPreferences({
        fontSize: "xl",
        lineSpacing: "airy",
        fontFamily: "sans",
        ambientParticles: false,
        batterySaver: true,
      }),
    ).toEqual({
      fontSize: "xl",
      lineSpacing: "airy",
      fontFamily: "sans",
      ambientParticles: false,
      batterySaver: true,
    });
    expect(normalizeReaderPreferences({ fontSize: "huge", fontFamily: "comic" })).toEqual(
      DEFAULT_READER_PREFERENCES,
    );
  });

  it("estimates word count and reading time accurately", () => {
    expect(estimateReadingStats("")).toEqual({
      words: 0,
      minutes: 1,
      label: "~1 min read · 0 words",
    });

    const sample = Array.from({ length: 440 }, () => "chronicle").join(" ");
    const stats = estimateReadingStats(sample, 220);
    expect(stats.words).toBe(440);
    expect(stats.minutes).toBe(2);
    expect(stats.label).toBe("~2 min read · 440 words");
  });

  it("formats shareable quotes with truncation and attribution", () => {
    const short = formatShareQuote(
      "The mirror remembers what the eye forgets.",
      "The Shattered Veil",
      3,
      "The Boy Who Saw The Truth",
    );
    expect(short).toBe(
      "“The mirror remembers what the eye forgets.”\n— The Boy Who Saw The Truth, Chapter 3: The Shattered Veil",
    );

    const longText = "a".repeat(400);
    const truncated = formatShareQuote(longText, "Echoes", 1, "Astral Veil");
    expect(truncated).toContain("…");
  });

  it("aggregates instant reaction counts from comment rows", () => {
    const comments = [
      { body: `${QUICK_REACTIONS[0].emoji} ${QUICK_REACTIONS[0].label}` },
      { body: `${QUICK_REACTIONS[0].emoji} ${QUICK_REACTIONS[0].label}` },
      { body: `${QUICK_REACTIONS[1].emoji} ${QUICK_REACTIONS[1].label}` },
      { body: "A regular reader whisper" },
      { body: `${QUICK_REACTIONS[4].emoji} ${QUICK_REACTIONS[4].label}` },
    ];
    const counts = aggregateChapterReactions(comments);
    expect(counts["Thrilling"]).toBe(2);
    expect(counts["Plot twist"]).toBe(1);
    expect(counts["Emotional"]).toBe(0);
    expect(counts["Deep lore"]).toBe(0);
    expect(counts["Masterpiece"]).toBe(1);
  });

  it("tracks daily reading streaks across same-day, consecutive, and broken days", () => {
    const day1 = new Date("2026-12-01T10:00:00.000Z");
    const day1Later = new Date("2026-12-01T22:00:00.000Z");
    const day2 = new Date("2026-12-02T09:00:00.000Z");
    const day5 = new Date("2026-12-05T09:00:00.000Z");

    const s1 = computeNextStreak(null, day1);
    expect(s1).toEqual({ count: 1, lastDate: "2026-12-01" });

    const s1Again = computeNextStreak(s1, day1Later);
    expect(s1Again).toEqual({ count: 1, lastDate: "2026-12-01" });

    const s2 = computeNextStreak(s1Again, day2);
    expect(s2).toEqual({ count: 2, lastDate: "2026-12-02" });

    const reset = computeNextStreak(s2, day5);
    expect(reset).toEqual({ count: 1, lastDate: "2026-12-05" });
  });

  it("builds a clean shareable sanctuary invite message", () => {
    const invite = buildSanctuaryInviteText(
      "The Boy Who Saw The Truth",
      "Super Admin",
      "https://example.com/sanctuary/the-boy-who-saw-the-truth",
    );
    expect(invite).toContain('"The Boy Who Saw The Truth"');
    expect(invite).toContain("Super Admin");
    expect(invite).toContain("https://example.com/sanctuary/the-boy-who-saw-the-truth");
  });
});
