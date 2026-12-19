import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  clearRoomMemoryCache,
  getMemoryCacheSize,
  getOrStreamFromMemory,
  invalidateRoomMemoryCache,
} from "@/lib/room-memory-cache.server";

describe("Ephemeral BYOK sanctuary memory stream cache", () => {
  beforeEach(() => {
    clearRoomMemoryCache();
  });

  it("streams from temporary memory on cache hit and invalidates cleanly", async () => {
    const fetcher = vi.fn(async () => [{ id: "ch-1", title: "Mirror" }]);

    const first = await getOrStreamFromMemory("room:test-sanctuary:chapters", fetcher, 60_000);
    const second = await getOrStreamFromMemory("room:test-sanctuary:chapters", fetcher, 60_000);

    expect(first).toEqual(second);
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(getMemoryCacheSize()).toBe(1);

    invalidateRoomMemoryCache("test-sanctuary");
    await getOrStreamFromMemory("room:test-sanctuary:chapters", fetcher, 60_000);
    expect(fetcher).toHaveBeenCalledTimes(2);
  });

  it("isolates sanctuaries, refreshes expired TTLs, and does not cache failed fetches", async () => {
    const a = await getOrStreamFromMemory("room:sanctuary-a:chapters", async () => ["A"], 60_000);
    const b = await getOrStreamFromMemory("room:sanctuary-b:chapters", async () => ["B"], 60_000);
    expect(a).toEqual(["A"]);
    expect(b).toEqual(["B"]);

    // Expired TTL refreshes
    const expFetcher = vi.fn(async () => "fresh");
    await getOrStreamFromMemory("room:exp:chapters", expFetcher, -1);
    await getOrStreamFromMemory("room:exp:chapters", expFetcher, 60_000);
    expect(expFetcher).toHaveBeenCalledTimes(2);

    // Failed fetch is not cached
    const failFetcher = vi.fn(async () => {
      throw new Error("Author DB down");
    });
    await expect(getOrStreamFromMemory("room:fail:chapters", failFetcher, 60_000)).rejects.toThrow(
      "Author DB down",
    );
    await expect(getOrStreamFromMemory("room:fail:chapters", failFetcher, 60_000)).rejects.toThrow(
      "Author DB down",
    );
    expect(failFetcher).toHaveBeenCalledTimes(2);
  });

  it("deduplicates concurrent in-flight fetches and evicts at capacity (100 entries)", async () => {
    let calls = 0;
    const slowFetcher = async () => {
      calls++;
      await new Promise((r) => setTimeout(r, 15));
      return "shared-result";
    };

    const [r1, r2, r3] = await Promise.all([
      getOrStreamFromMemory("room:concurrent:chapters", slowFetcher, 60_000),
      getOrStreamFromMemory("room:concurrent:chapters", slowFetcher, 60_000),
      getOrStreamFromMemory("room:concurrent:chapters", slowFetcher, 60_000),
    ]);
    expect(r1).toBe("shared-result");
    expect(r2).toBe("shared-result");
    expect(r3).toBe("shared-result");
    expect(calls).toBe(1);

    for (let i = 0; i < 120; i++) {
      await getOrStreamFromMemory(`room:cap-${i}:chapters`, async () => i, 60_000);
    }
    expect(getMemoryCacheSize()).toBeLessThanOrEqual(100);
  });
});
