import { beforeEach, describe, expect, it } from "vitest";
import { checkMemoryRateLimit, resetMemoryRateLimits } from "../src/lib/rate-limit.server";

describe("Rate Limiter Concurrency & Burst Load Tests", () => {
  beforeEach(() => {
    resetMemoryRateLimits();
  });

  it("allows exactly the configured limit under 100 simultaneous requests", () => {
    const limit = 20;
    const results = Array.from({ length: 100 }, () =>
      checkMemoryRateLimit("burst-user", "chat_send", limit, 1),
    );
    const allowedCount = results.filter((r) => r.allowed).length;
    const blockedCount = results.filter((r) => !r.allowed).length;

    expect(allowedCount).toBe(limit);
    expect(blockedCount).toBe(80);
  });

  it("isolates limits strictly across different users and actions", () => {
    for (let i = 0; i < 5; i++) {
      expect(checkMemoryRateLimit("user-a", "character_chat_burst", 5, 1).allowed).toBe(true);
    }
    expect(checkMemoryRateLimit("user-a", "character_chat_burst", 5, 1).allowed).toBe(false);

    // Different user on same action is unaffected
    expect(checkMemoryRateLimit("user-b", "character_chat_burst", 5, 1).allowed).toBe(true);
    // Same user on different action is unaffected
    expect(checkMemoryRateLimit("user-a", "chat_send", 5, 1).allowed).toBe(true);
  });

  it("sustains 5,000+ rapid checks across unique keys within a tight latency budget", () => {
    const start = performance.now();
    for (let i = 0; i < 5500; i++) {
      const res = checkMemoryRateLimit(`visitor-${i}`, "keeper_chat", 10, 1);
      expect(res.allowed).toBe(true);
    }
    const elapsedMs = performance.now() - start;
    expect(elapsedMs).toBeLessThan(1500);
  });

  it("returns consistent resetAt timestamps in the future", () => {
    const now = Date.now();
    const res = checkMemoryRateLimit("timing-user", "keeper_chat", 5, 15);
    expect(res.resetAt.getTime()).toBeGreaterThan(now);
    expect(res.resetAt.getTime() - now).toBeLessThanOrEqual(15 * 60 * 1000);
  });
});
