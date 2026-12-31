import { beforeEach, describe, expect, it } from "vitest";
import { extractDraftMetrics, rankHybridLoreSources } from "../src/lib/ai-quality";
import { runLoreMappingSwarm } from "../src/lib/lore-swarm";
import { checkMemoryRateLimit, resetMemoryRateLimits } from "../src/lib/rate-limit.server";
import {
  clearRoomMemoryCache,
  getMemoryCacheSize,
  getOrStreamFromMemory,
} from "../src/lib/room-memory-cache.server";

describe("High-Scale Load Benchmark (160k+ Requests & 50k Heavy Tasks)", () => {
  beforeEach(() => {
    resetMemoryRateLimits();
    clearRoomMemoryCache();
  });

  it("handles 160,000 rate-limit checks with bounded memory under tight latency", () => {
    const start = performance.now();
    let allowed = 0;
    for (let i = 0; i < 160_000; i++) {
      const res = checkMemoryRateLimit(`user-${i % 15_000}`, "api_hit", 20, 1);
      if (res.allowed) allowed += 1;
    }
    const elapsedMs = performance.now() - start;

    console.info(
      `[benchmark] 160,000 rate-limit checks completed in ${elapsedMs.toFixed(1)}ms (${Math.round(160_000 / (elapsedMs / 1000)).toLocaleString()} ops/s, allowed=${allowed})`,
    );
    expect(allowed).toBe(160_000);
    expect(elapsedMs).toBeLessThan(8_000);
  });

  it("handles 50,000 cached stream reads cleanly with bounded eviction", async () => {
    let fetches = 0;
    const start = performance.now();
    for (let i = 0; i < 50_000; i++) {
      const key = `room:s-${i % 50}:chapter:1`;
      await getOrStreamFromMemory(
        key,
        async () => {
          fetches += 1;
          return { ok: true, id: i % 50 };
        },
        60_000,
      );
    }
    const elapsedMs = performance.now() - start;

    console.info(
      `[benchmark] 50,000 cache reads completed in ${elapsedMs.toFixed(1)}ms (upstream fetches=${fetches}, size=${getMemoryCacheSize()})`,
    );
    expect(fetches).toBe(50);
    expect(getMemoryCacheSize()).toBeLessThanOrEqual(100);
    expect(elapsedMs).toBeLessThan(5_000);
  });

  it("executes 50,000 heavy AI/lore tasks (metrics + Lore swarm + hybrid retrieval)", () => {
    const sampleDraft =
      'Darius suddenly saw the fractured mirror. "Do not look away," Elena whispered. ' +
      "The shadow crept across the shadow floor until shadow swallowed the hall. He really felt afraid.";

    const chapters = [
      { id: "c1", number: 1, slug: "ch-1", title: "The First Mirror", summary: "Darius wakes." },
      {
        id: "c2",
        number: 2,
        slug: "ch-2",
        title: "The Order",
        summary: "Darius enters the Archive of Mirrors with The Veiled Journal.",
      },
    ];
    const characters = [
      { character_id: "elena", character_name: "Elena", event_context: "Watcher of the gate." },
    ];
    const loreSources = [
      {
        title: "Mirror Canon",
        raw_text: "Mirrors inside the Archive reveal hidden truth when spoken to.",
        updated_at: "2026-12-30T00:00:00.000Z",
      },
      {
        title: "Old Harbor Notes",
        raw_text: "Salt ships depart at dusk from the eastern docks.",
        updated_at: "2026-06-01T00:00:00.000Z",
      },
    ];
    const completed = new Set([1, 2]);
    const nowMs = Date.parse("2026-12-31T00:00:00.000Z");

    const start = performance.now();
    for (let i = 0; i < 20_000; i++) {
      extractDraftMetrics(sampleDraft);
    }
    for (let i = 0; i < 15_000; i++) {
      runLoreMappingSwarm({
        roomSlug: "the-boy-who-saw-the-truth",
        chapters,
        characters,
        completedChapters: completed,
        showAll: false,
      });
    }
    for (let i = 0; i < 15_000; i++) {
      rankHybridLoreSources(loreSources, "How do the mirrors work inside the Archive?", 3, nowMs);
    }
    const elapsedMs = performance.now() - start;

    console.info(
      `[benchmark] 50,000 heavy tasks (20k metrics + 15k Lore swarm + 15k hybrid RAG) completed in ${elapsedMs.toFixed(1)}ms (${Math.round(50_000 / (elapsedMs / 1000)).toLocaleString()} tasks/s)`,
    );
    expect(elapsedMs).toBeLessThan(15_000);
  }, 30_000);
});
