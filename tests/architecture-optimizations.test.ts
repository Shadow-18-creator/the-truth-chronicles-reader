import fs from "node:fs";
import path from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import {
  clearRoomMemoryCache,
  getOrStreamFromMemory,
  getRoomMemoryCacheStats,
} from "@/lib/room-memory-cache.server";
import { analyzeSupabasePoolerUrl } from "@/lib/supabase-pooler";

describe("Production Architecture Optimizations", () => {
  beforeEach(() => {
    clearRoomMemoryCache();
  });

  it("tracks ephemeral cache hits, misses, and hit rate accurately", async () => {
    expect(getRoomMemoryCacheStats()).toEqual({
      size: 0,
      maxEntries: 100,
      hits: 0,
      misses: 0,
      hitRate: 0,
    });

    await getOrStreamFromMemory("room:a:ch:1", async () => "ch1", 60_000); // miss
    await getOrStreamFromMemory("room:a:ch:1", async () => "ch1", 60_000); // hit
    await getOrStreamFromMemory("room:a:ch:1", async () => "ch1", 60_000); // hit
    await getOrStreamFromMemory("room:a:ch:1", async () => "ch1", 60_000); // hit

    const stats = getRoomMemoryCacheStats();
    expect(stats.size).toBe(1);
    expect(stats.misses).toBe(1);
    expect(stats.hits).toBe(3);
    expect(stats.hitRate).toBe(0.75);
  });

  it("recommends Supabase Transaction Pooler (port 6543) for direct port 5432 URLs", () => {
    const direct = analyzeSupabasePoolerUrl(
      "postgresql://postgres:pass@db.example.supabase.co:5432/postgres",
    );
    expect(direct.valid).toBe(true);
    expect(direct.isPooled).toBe(false);
    expect(direct.port).toBe("5432");
    expect(direct.recommendedUrl).toContain(":6543/");
    expect(direct.recommendedUrl).toContain("pgbouncer=true");

    const pooled = analyzeSupabasePoolerUrl(
      "postgresql://postgres:pass@aws-0.pooler.supabase.com:6543/postgres?pgbouncer=true",
    );
    expect(pooled.valid).toBe(true);
    expect(pooled.isPooled).toBe(true);
    expect(pooled.port).toBe("6543");

    expect(analyzeSupabasePoolerUrl("https://not-postgres.example.com").valid).toBe(false);
    expect(analyzeSupabasePoolerUrl("").valid).toBe(false);
    expect(analyzeSupabasePoolerUrl("not-a-url").valid).toBe(false);
  });

  it("ships immutable Cloudflare Edge CDN cache headers and security headers in public/_headers", () => {
    const headersFile = fs.readFileSync(path.join(process.cwd(), "public", "_headers"), "utf8");
    expect(headersFile).toContain("/assets/*");
    expect(headersFile).toContain("immutable");
    expect(headersFile).toContain("X-Content-Type-Options: nosniff");
    expect(headersFile).toContain("Referrer-Policy: strict-origin-when-cross-origin");
    expect(headersFile).toContain("X-Frame-Options: SAMEORIGIN");
  });
});
