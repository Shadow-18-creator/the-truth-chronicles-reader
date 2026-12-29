import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  checkMemoryRateLimit,
  checkRateLimit,
  resetMemoryRateLimits,
} from "../src/lib/rate-limit.server";

describe("rate-limit.server", () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    resetMemoryRateLimits();
    process.env = { ...originalEnv };
    delete process.env.SUPABASE_URL;
    delete process.env.VITE_SUPABASE_URL;
    delete process.env.SUPABASE_SERVICE_ROLE_KEY;
  });

  afterEach(() => {
    vi.restoreAllMocks();
    process.env = { ...originalEnv };
  });

  it("enforces limits in memory and blocks once exceeded", () => {
    const r1 = checkMemoryRateLimit("user-1", "chat", 2, 15);
    const r2 = checkMemoryRateLimit("user-1", "chat", 2, 15);
    const r3 = checkMemoryRateLimit("user-1", "chat", 2, 15);

    expect(r1.allowed).toBe(true);
    expect(r1.remaining).toBe(1);
    expect(r2.allowed).toBe(true);
    expect(r2.remaining).toBe(0);
    expect(r3.allowed).toBe(false);
    expect(r3.remaining).toBe(0);
  });

  it("resets in-memory buckets when resetMemoryRateLimits is called", () => {
    checkMemoryRateLimit("user-2", "upload", 1, 10);
    expect(checkMemoryRateLimit("user-2", "upload", 1, 10).allowed).toBe(false);

    resetMemoryRateLimits();
    expect(checkMemoryRateLimit("user-2", "upload", 1, 10).allowed).toBe(true);
  });

  it("fails closed when Supabase RPC errors", async () => {
    process.env.SUPABASE_URL = "https://example.supabase.co";
    process.env.SUPABASE_SERVICE_ROLE_KEY = "service-role-key";

    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response("internal error", { status: 500 }),
    );

    const result = await checkRateLimit("user-3", "keeper", 5, 10);
    expect(result.allowed).toBe(false);
    expect(result.remaining).toBe(0);
  });

  it("fails closed when Supabase RPC fetch throws", async () => {
    process.env.SUPABASE_URL = "https://example.supabase.co";
    process.env.SUPABASE_SERVICE_ROLE_KEY = "service-role-key";

    vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("network down"));

    const result = await checkRateLimit("user-4", "keeper", 5, 10);
    expect(result.allowed).toBe(false);
    expect(result.remaining).toBe(0);
  });

  it("enforces in-memory rate limits when increment_rate_limit RPC is missing (PGRST202)", async () => {
    process.env.SUPABASE_URL = "https://example.supabase.co";
    process.env.SUPABASE_SERVICE_ROLE_KEY = "service-role-key";

    vi.spyOn(globalThis, "fetch").mockImplementation(
      async () =>
        new Response(
          JSON.stringify({
            code: "PGRST202",
            message: "Could not find the function public.increment_rate_limit in the schema cache",
          }),
          { status: 404, headers: { "Content-Type": "application/json" } },
        ),
    );

    const first = await checkRateLimit("user-5", "chat_send", 2, 1);
    const second = await checkRateLimit("user-5", "chat_send", 2, 1);
    const third = await checkRateLimit("user-5", "chat_send", 2, 1);

    expect(first.allowed).toBe(true);
    expect(first.remaining).toBe(1);
    expect(second.allowed).toBe(true);
    expect(second.remaining).toBe(0);
    expect(third.allowed).toBe(false);
    expect(third.remaining).toBe(0);
  });
});
