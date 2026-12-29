import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  clearRoomMemoryCache,
  getMemoryCacheSize,
  getOrStreamFromMemory,
  invalidateRoomMemoryCache,
} from "../src/lib/room-memory-cache.server";

describe("Server Load Capacity & Ephemeral Cache Stress Tests", () => {
  beforeEach(() => {
    clearRoomMemoryCache();
  });

  it("deduplicates 200 concurrent reader requests for the same chapter into 1 fetch", async () => {
    const fetcher = vi.fn(async () => {
      await new Promise((r) => setTimeout(r, 15));
      return { title: "Chapter 1", body: "Content under load" };
    });

    const start = performance.now();
    const results = await Promise.all(
      Array.from({ length: 200 }, () => getOrStreamFromMemory("room:alpha:ch:1", fetcher, 60_000)),
    );
    const elapsedMs = performance.now() - start;

    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(results).toHaveLength(200);
    expect(results.every((r) => r.title === "Chapter 1")).toBe(true);
    expect(elapsedMs).toBeLessThan(1000);
  });

  it("enforces bounded capacity across 250 distinct sanctuary keys without unbounded growth", async () => {
    await Promise.all(
      Array.from({ length: 250 }, (_, i) =>
        getOrStreamFromMemory(`room:s-${i}:overview`, async () => ({ id: i }), 60_000),
      ),
    );

    expect(getMemoryCacheSize()).toBeLessThanOrEqual(100);
  });

  it("isolates multi-sanctuary invalidation strictly under mixed load", async () => {
    await getOrStreamFromMemory("room:alpha:ch:1", async () => "alpha-1", 60_000);
    await getOrStreamFromMemory("room:alpha:ch:2", async () => "alpha-2", 60_000);
    await getOrStreamFromMemory("room:beta:ch:1", async () => "beta-1", 60_000);

    invalidateRoomMemoryCache("alpha");

    const alphaRefetch = vi.fn(async () => "alpha-1-fresh");
    const betaRefetch = vi.fn(async () => "should-not-run");

    const alphaVal = await getOrStreamFromMemory("room:alpha:ch:1", alphaRefetch, 60_000);
    const betaVal = await getOrStreamFromMemory("room:beta:ch:1", betaRefetch, 60_000);

    expect(alphaVal).toBe("alpha-1-fresh");
    expect(alphaRefetch).toHaveBeenCalledTimes(1);
    expect(betaVal).toBe("beta-1");
    expect(betaRefetch).toHaveBeenCalledTimes(0);
  });

  it("never poisons cache when upstream fetcher fails under load", async () => {
    let calls = 0;
    const flakyFetcher = async () => {
      calls += 1;
      if (calls === 1) throw new Error("upstream timeout");
      return "recovered";
    };

    await expect(getOrStreamFromMemory("room:flaky:ch:1", flakyFetcher, 60_000)).rejects.toThrow(
      "upstream timeout",
    );
    expect(getMemoryCacheSize()).toBe(0);

    const recovered = await getOrStreamFromMemory("room:flaky:ch:1", flakyFetcher, 60_000);
    expect(recovered).toBe("recovered");
    expect(calls).toBe(2);
  });
});
