import { describe, expect, it, vi } from "vitest";
import {
  getMemoryCacheSize,
  getOrStreamFromMemory,
  invalidateRoomMemoryCache,
} from "@/lib/room-memory-cache.server";

describe("Ephemeral BYOK sanctuary memory stream cache", () => {
  it("streams from temporary memory on cache hit and invalidates cleanly", async () => {
    const fetcher = vi.fn(async () => [{ id: "ch-1", title: "Mirror" }]);

    const first = await getOrStreamFromMemory("room:test-sanctuary:chapters", fetcher, 60_000);
    const second = await getOrStreamFromMemory("room:test-sanctuary:chapters", fetcher, 60_000);

    expect(first).toEqual(second);
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(getMemoryCacheSize()).toBeGreaterThanOrEqual(1);

    invalidateRoomMemoryCache("test-sanctuary");
    await getOrStreamFromMemory("room:test-sanctuary:chapters", fetcher, 60_000);
    expect(fetcher).toHaveBeenCalledTimes(2);
  });
});
