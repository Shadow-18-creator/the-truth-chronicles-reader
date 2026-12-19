import { beforeEach, describe, expect, it } from "vitest";
import {
  evaluateReadingProgress,
  filterChaptersForReader,
  MIN_INTERVAL_GAP_MS,
  MIN_READING_DURATION_SECONDS,
  MIN_SCROLL_INTERVALS,
  MIN_SCROLL_PERCENT,
} from "@/lib/keeper-progress";
import {
  getCompletedChapterNumbersForReader,
  recordReaderProgressHeartbeat,
  resetMemoryKeeperProgress,
} from "@/lib/keeper-progress.server";

describe("Keeper Per-Reader Time-Gated Memory", () => {
  beforeEach(() => {
    resetMemoryKeeperProgress();
  });

  it("does NOT unlock a chapter when a reader scrolls straight to 100% without enough time or intervals", () => {
    const fastJump = evaluateReadingProgress(
      {
        elapsedSeconds: 0,
        scrollIntervals: 0,
        maxScrollPercent: 0,
        lastHeartbeatAtMs: 0,
        completedAt: null,
      },
      { scrollPercent: 100, elapsedDeltaSeconds: 2, nowMs: 10_000 },
    );

    expect(fastJump.maxScrollPercent).toBe(100);
    expect(fastJump.scrollIntervals).toBe(1);
    expect(fastJump.completed).toBe(false);
    expect(fastJump.newlyCompleted).toBe(false);
  });

  it("requires time gaps between scroll intervals before counting them toward completion", () => {
    const s1 = evaluateReadingProgress(
      {
        elapsedSeconds: 0,
        scrollIntervals: 0,
        maxScrollPercent: 0,
        lastHeartbeatAtMs: 0,
        completedAt: null,
      },
      { scrollPercent: 40, elapsedDeltaSeconds: 10, nowMs: 10_000 },
    );
    expect(s1.scrollIntervals).toBe(1);

    // Too soon (only 2s later, below MIN_INTERVAL_GAP_MS) — interval count must not advance
    const tooSoon = evaluateReadingProgress(
      {
        elapsedSeconds: s1.elapsedSeconds,
        scrollIntervals: s1.scrollIntervals,
        maxScrollPercent: s1.maxScrollPercent,
        lastHeartbeatAtMs: 10_000,
        completedAt: s1.completedAt,
      },
      { scrollPercent: 75, elapsedDeltaSeconds: 2, nowMs: 12_000 },
    );
    expect(tooSoon.scrollIntervals).toBe(1);
    expect(tooSoon.completed).toBe(false);
  });

  it("unlocks chapter summary in Keeper memory once duration, intervals, and scroll depth are met", () => {
    const t0 = 100_000;
    const step1 = evaluateReadingProgress(
      {
        elapsedSeconds: 0,
        scrollIntervals: 0,
        maxScrollPercent: 0,
        lastHeartbeatAtMs: 0,
        completedAt: null,
      },
      { scrollPercent: 35, elapsedDeltaSeconds: 10, nowMs: t0 },
    );
    const step2 = evaluateReadingProgress(
      { ...step1, lastHeartbeatAtMs: t0 },
      { scrollPercent: 65, elapsedDeltaSeconds: 10, nowMs: t0 + MIN_INTERVAL_GAP_MS + 2000 },
    );
    const step3 = evaluateReadingProgress(
      { ...step2, lastHeartbeatAtMs: t0 + MIN_INTERVAL_GAP_MS + 2000 },
      {
        scrollPercent: MIN_SCROLL_PERCENT,
        elapsedDeltaSeconds: MIN_READING_DURATION_SECONDS - 20,
        nowMs: t0 + (MIN_INTERVAL_GAP_MS + 2000) * 2,
      },
    );

    expect(step3.elapsedSeconds).toBeGreaterThanOrEqual(MIN_READING_DURATION_SECONDS);
    expect(step3.scrollIntervals).toBeGreaterThanOrEqual(MIN_SCROLL_INTERVALS);
    expect(step3.completed).toBe(true);
    expect(step3.newlyCompleted).toBe(true);
  });

  it("isolates Keeper chapter memory per reader so readers do not get identical corpora", async () => {
    const roomId = "room-1";
    const chapters = [
      { number: 1, title: "The Mirror" },
      { number: 2, title: "The Cipher" },
      { number: 3, title: "The Vault" },
    ];

    // Reader A finishes Chapter 1 and Chapter 2
    for (const [chId, chNum] of [
      ["ch-1", 1],
      ["ch-2", 2],
    ] as const) {
      await recordReaderProgressHeartbeat({
        readerKey: "user:reader-a",
        roomId,
        chapterId: chId,
        chapterNumber: chNum,
        scrollPercent: 30,
        elapsedDeltaSeconds: 10,
        nowMs: 1_000,
      });
      await recordReaderProgressHeartbeat({
        readerKey: "user:reader-a",
        roomId,
        chapterId: chId,
        chapterNumber: chNum,
        scrollPercent: 65,
        elapsedDeltaSeconds: 10,
        nowMs: 11_000,
      });
      await recordReaderProgressHeartbeat({
        readerKey: "user:reader-a",
        roomId,
        chapterId: chId,
        chapterNumber: chNum,
        scrollPercent: 95,
        elapsedDeltaSeconds: 15,
        nowMs: 21_000,
      });
    }

    // Reader B only skims Chapter 1 in 2 seconds (not completed)
    await recordReaderProgressHeartbeat({
      readerKey: "user:reader-b",
      roomId,
      chapterId: "ch-1",
      chapterNumber: 1,
      scrollPercent: 100,
      elapsedDeltaSeconds: 2,
      nowMs: 1_000,
    });

    const readerACompleted = await getCompletedChapterNumbersForReader("user:reader-a", roomId);
    const readerBCompleted = await getCompletedChapterNumbersForReader("user:reader-b", roomId);

    expect(filterChaptersForReader(chapters, readerACompleted).map((c) => c.number)).toEqual([
      1, 2,
    ]);
    expect(filterChaptersForReader(chapters, readerBCompleted)).toEqual([]);
  });

  it("caps client-claimed elapsedDeltaSeconds against actual server wall-clock time", () => {
    const t0 = 50_000;
    const first = evaluateReadingProgress(
      {
        elapsedSeconds: 0,
        scrollIntervals: 0,
        maxScrollPercent: 0,
        lastHeartbeatAtMs: 0,
        completedAt: null,
      },
      { scrollPercent: 40, elapsedDeltaSeconds: 60, nowMs: t0 },
    );
    expect(first.elapsedSeconds).toBe(10);
    expect(first.completed).toBe(false);

    const forged = evaluateReadingProgress(
      { ...first, lastHeartbeatAtMs: t0 },
      { scrollPercent: 100, elapsedDeltaSeconds: 60, nowMs: t0 + 1000 },
    );
    expect(forged.elapsedSeconds).toBe(11);
    expect(forged.scrollIntervals).toBe(1);
    expect(forged.completed).toBe(false);
  });
});
