import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  evaluateReadingProgress,
  filterChaptersForReader,
  formatReadingDuration,
  MAX_HEARTBEAT_DELTA_SECONDS,
  MIN_INTERVAL_GAP_MS,
  MIN_READING_DURATION_SECONDS,
  MIN_SCROLL_INTERVALS,
  MIN_SCROLL_PERCENT,
} from "@/lib/keeper-progress";
import {
  createMemoryKeeperProgressStore,
  getCompletedChapterNumbersForReader,
  getReaderActivitySummary,
  recordReaderProgressHeartbeat,
  setKeeperProgressStoreForTests,
} from "@/lib/keeper-progress.server";

describe("Keeper Per-Reader Server-Anchored Time-Gated Memory", () => {
  beforeEach(() => {
    setKeeperProgressStoreForTests(createMemoryKeeperProgressStore());
  });

  afterEach(() => {
    setKeeperProgressStoreForTests(null);
  });

  it("does NOT unlock a chapter when a reader scrolls straight to 100% on the first heartbeat", () => {
    const fastJump = evaluateReadingProgress(
      {
        elapsedSeconds: 0,
        scrollIntervals: 0,
        maxScrollPercent: 0,
        lastHeartbeatAtMs: 0,
        completedAt: null,
      },
      { scrollPercent: 100, elapsedDeltaSeconds: 60, nowMs: 10_000 },
    );

    // First heartbeat anchors at 0s elapsed — ignores client-claimed 60s
    expect(fastJump.elapsedSeconds).toBe(0);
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
    expect(s1.elapsedSeconds).toBe(0);

    // Too soon (only 2s later, below MIN_INTERVAL_GAP_MS) — interval count must not advance
    const tooSoon = evaluateReadingProgress(
      {
        elapsedSeconds: s1.elapsedSeconds,
        scrollIntervals: s1.scrollIntervals,
        maxScrollPercent: s1.maxScrollPercent,
        lastHeartbeatAtMs: 10_000,
        completedAt: s1.completedAt,
      },
      { scrollPercent: 75, elapsedDeltaSeconds: 50, nowMs: 12_000 },
    );
    expect(tooSoon.elapsedSeconds).toBe(2); // Server delta = 2s, client 50s ignored
    expect(tooSoon.scrollIntervals).toBe(1);
    expect(tooSoon.completed).toBe(false);
  });

  it("unlocks chapter summary in Keeper memory once server duration, intervals, and scroll depth are met", () => {
    const t0 = 100_000;
    const step1 = evaluateReadingProgress(
      {
        elapsedSeconds: 0,
        scrollIntervals: 0,
        maxScrollPercent: 0,
        lastHeartbeatAtMs: 0,
        completedAt: null,
      },
      { scrollPercent: 35, nowMs: t0 },
    );
    const t1 = t0 + MIN_INTERVAL_GAP_MS + 7_000; // +15s
    const step2 = evaluateReadingProgress(
      { ...step1, lastHeartbeatAtMs: t0 },
      { scrollPercent: 65, nowMs: t1 },
    );
    const t2 = t1 + MIN_INTERVAL_GAP_MS + 7_000; // +15s (total 30s)
    const step3 = evaluateReadingProgress(
      { ...step2, lastHeartbeatAtMs: t1 },
      { scrollPercent: MIN_SCROLL_PERCENT, nowMs: t2 },
    );

    expect(step3.elapsedSeconds).toBeGreaterThanOrEqual(MIN_READING_DURATION_SECONDS);
    expect(step3.scrollIntervals).toBeGreaterThanOrEqual(MIN_SCROLL_INTERVALS);
    expect(step3.completed).toBe(true);
    expect(step3.newlyCompleted).toBe(true);
  });

  it("enforces MAX_HEARTBEAT_DELTA_SECONDS even when a long wall-clock gap occurs", () => {
    const t0 = 10_000;
    const step1 = evaluateReadingProgress(
      {
        elapsedSeconds: 0,
        scrollIntervals: 0,
        maxScrollPercent: 0,
        lastHeartbeatAtMs: 0,
        completedAt: null,
      },
      { scrollPercent: 20, nowMs: t0 },
    );

    // Reader returns 2 hours later — single heartbeat must cap at MAX_HEARTBEAT_DELTA_SECONDS
    const afterLongIdle = evaluateReadingProgress(
      { ...step1, lastHeartbeatAtMs: t0 },
      { scrollPercent: 95, elapsedDeltaSeconds: 7200, nowMs: t0 + 7_200_000 },
    );
    expect(afterLongIdle.elapsedSeconds).toBe(MAX_HEARTBEAT_DELTA_SECONDS);
    expect(afterLongIdle.scrollIntervals).toBe(2);
    expect(afterLongIdle.completed).toBe(false);
  });

  it("isolates Keeper chapter memory per reader via the injected test adapter", async () => {
    const roomId = "room-1";
    const chapters = [
      { number: 1, title: "The Mirror" },
      { number: 2, title: "The Cipher" },
      { number: 3, title: "The Vault" },
    ];

    // Reader A finishes Chapter 1 and Chapter 2 across 40s server-anchored intervals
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
        elapsedDeltaSeconds: 0,
        nowMs: 1_000,
      });
      await recordReaderProgressHeartbeat({
        readerKey: "user:reader-a",
        roomId,
        chapterId: chId,
        chapterNumber: chNum,
        scrollPercent: 65,
        elapsedDeltaSeconds: 15,
        nowMs: 16_000,
      });
      await recordReaderProgressHeartbeat({
        readerKey: "user:reader-a",
        roomId,
        chapterId: chId,
        chapterNumber: chNum,
        scrollPercent: 95,
        elapsedDeltaSeconds: 20,
        nowMs: 36_000,
      });
    }

    // Reader B attempts forged jump claiming 60s elapsed on first heartbeat
    await recordReaderProgressHeartbeat({
      readerKey: "user:reader-b",
      roomId,
      chapterId: "ch-1",
      chapterNumber: 1,
      scrollPercent: 100,
      elapsedDeltaSeconds: 60,
      nowMs: 1_000,
    });

    const readerACompleted = await getCompletedChapterNumbersForReader("user:reader-a", roomId);
    const readerBCompleted = await getCompletedChapterNumbersForReader("user:reader-b", roomId);

    expect(filterChaptersForReader(chapters, readerACompleted).map((c) => c.number)).toEqual([
      1, 2,
    ]);
    expect(filterChaptersForReader(chapters, readerBCompleted)).toEqual([]);

    const summaryA = await getReaderActivitySummary("user:reader-a", roomId);
    expect(summaryA.completedChapters).toEqual([1, 2]);
    expect(summaryA.totalReadingSeconds).toBe(70);
    expect(summaryA.totalScrollIntervals).toBe(6);
    expect(summaryA.chapters).toHaveLength(2);

    const summaryB = await getReaderActivitySummary("user:reader-b", roomId);
    expect(summaryB.completedChapters).toEqual([]);
    expect(summaryB.totalReadingSeconds).toBe(0);
    expect(summaryB.totalScrollIntervals).toBe(1);
  });

  it("formats reading durations cleanly for display", () => {
    expect(formatReadingDuration(0)).toBe("0s");
    expect(formatReadingDuration(45)).toBe("45s");
    expect(formatReadingDuration(120)).toBe("2m");
    expect(formatReadingDuration(135)).toBe("2m 15s");
    expect(formatReadingDuration(3720)).toBe("1h 2m");
  });
});
