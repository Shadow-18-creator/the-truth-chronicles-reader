import { describe, expect, it } from "vitest";
import {
  buildCompactStoryBibleContext,
  extractDraftMetrics,
  rankHybridLoreSources,
} from "@/lib/ai-quality";
import {
  aggregateChapterReactions,
  estimateReadingStats,
  formatShareQuote,
} from "@/lib/reader-experience";
import { getTranslationLanguage } from "@/lib/translation-catalog";

describe("Unicode, RTL & 60k-Character Long-Draft Edge Cases", () => {
  it("handles Arabic, Urdu, Hindi, and emoji inputs safely without crashing", () => {
    const arabic = "المرآة تتذكر ما تنساه العين. ✨ الظل يقترب من القاعة.";
    const hindi = "दर्पण वह याद रखता है जो आँख भूल जाती है। 🔥 सत्य छिपा है।";

    const arStats = estimateReadingStats(arabic);
    const hiStats = estimateReadingStats(hindi);
    expect(arStats.words).toBeGreaterThan(0);
    expect(hiStats.words).toBeGreaterThan(0);

    const quote = formatShareQuote(arabic, "المرايا", 2, "The Boy Who Saw The Truth");
    expect(quote).toContain(arabic);

    expect(getTranslationLanguage("ar")?.dir).toBe("rtl");
    expect(getTranslationLanguage("ur")?.dir).toBe("rtl");
  });

  it("handles whitespace-only and empty inputs cleanly", () => {
    const emptyMetrics = extractDraftMetrics("   \n\t   ");
    expect(emptyMetrics.words).toBe(0);
    expect(emptyMetrics.dialogueRatio).toBe(0);
    expect(emptyMetrics.topRepeatedWords).toEqual([]);

    expect(aggregateChapterReactions(null)["Thrilling"]).toBe(0);
    expect(aggregateChapterReactions([])["Masterpiece"]).toBe(0);
    expect(buildCompactStoryBibleContext([], "Darius")).toBe("");
    expect(rankHybridLoreSources([], "Darius")).toEqual([]);
  });

  it("processes a 60,000-character draft accurately within a strict latency budget", () => {
    const sentence =
      'Darius stepped quietly across the mirror floor. "Do not look behind you," he whispered. ';
    const longDraft = sentence.repeat(Math.ceil(60_000 / sentence.length)).slice(0, 60_000);

    const start = performance.now();
    const metrics = extractDraftMetrics(longDraft);
    const readingStats = estimateReadingStats(longDraft);
    const bibleCtx = buildCompactStoryBibleContext(
      [
        { name: "Darius", kind: "character", summary: "Sees beyond mirrors." },
        { name: "Unmentioned Lord", kind: "character", summary: "Never appears here." },
      ],
      longDraft,
    );
    const elapsedMs = performance.now() - start;

    expect(metrics.words).toBeGreaterThan(5000);
    expect(metrics.dialogueRatio).toBeGreaterThan(0.2);
    expect(readingStats.minutes).toBeGreaterThan(20);
    expect(bibleCtx).toContain("Darius");
    expect(bibleCtx).not.toContain("Unmentioned Lord");
    expect(elapsedMs).toBeLessThan(500);
  });

  it("truncates oversized quote strings safely with ellipsis", () => {
    const oversized = "Truth ".repeat(200);
    const quote = formatShareQuote(oversized, "Veil", 5, "Sanctuary");
    expect(quote).toContain("…");
    expect(quote.length).toBeLessThan(400);
  });
});
