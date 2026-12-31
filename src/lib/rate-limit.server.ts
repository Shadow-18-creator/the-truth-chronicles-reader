// Server-only rate-limit helper. Uses atomic DB increments with in-memory fallback
// and fail-closed behaviour on backend errors.
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

export type RateLimitResult = {
  allowed: boolean;
  remaining: number;
  resetAt: Date;
};

const memoryBuckets = new Map<string, { count: number; expiresAt: number }>();
const MAX_MEMORY_BUCKETS = 20_000;
const SWEEP_INTERVAL_MS = 30_000;
let lastSweepAtMs = 0;
let cachedAdminKey = "";
let cachedAdminClient: ReturnType<typeof createClient<Database>> | null = null;

function getAdminClient(
  url: string,
  serviceKey: string,
): ReturnType<typeof createClient<Database>> {
  const cacheKey = `${url}|${serviceKey}`;
  if (!cachedAdminClient || cachedAdminKey !== cacheKey) {
    cachedAdminClient = createClient<Database>(url, serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    cachedAdminKey = cacheKey;
  }
  return cachedAdminClient;
}

function isMissingRateLimitRpcError(code?: string | null, message?: string | null): boolean {
  const normalizedCode = (code ?? "").toUpperCase();
  const normalizedMessage = (message ?? "").toLowerCase();
  return (
    normalizedCode === "PGRST202" ||
    normalizedCode === "42883" ||
    (normalizedMessage.includes("increment_rate_limit") &&
      (normalizedMessage.includes("could not find") ||
        normalizedMessage.includes("does not exist")))
  );
}

function getBucketWindow(
  windowMinutes: number,
  nowMs = Date.now(),
): {
  bucketStartMs: number;
  expiresAt: number;
} {
  const windowMs = windowMinutes * 60_000;
  const bucketStartMs = Math.floor(nowMs / windowMs) * windowMs;
  return { bucketStartMs, expiresAt: bucketStartMs + windowMs };
}

/**
 * Synchronous in-process atomic bucket check used when `SUPABASE_SERVICE_ROLE_KEY`
 * is absent (e.g. local dev/tests) or when the DB RPC is missing, without failing open.
 */
export function checkMemoryRateLimit(
  key: string,
  action: string,
  limit: number,
  windowMinutes: number,
): RateLimitResult {
  const now = Date.now();
  const { bucketStartMs, expiresAt } = getBucketWindow(windowMinutes, now);
  const resetAt = new Date(expiresAt);
  const memKey = `${key}|${action}|${bucketStartMs}`;

  const existing = memoryBuckets.get(memKey);
  if (existing && existing.expiresAt > now) {
    if (existing.count >= limit) {
      return { allowed: false, remaining: 0, resetAt };
    }
    existing.count += 1;
    return { allowed: true, remaining: Math.max(0, limit - existing.count), resetAt };
  }

  // Amortized O(1) cleanup: sweep expired entries at most once per SWEEP_INTERVAL_MS
  // and evict strictly on new insertions at capacity (eliminates O(N) per-request scans).
  if (memoryBuckets.size >= MAX_MEMORY_BUCKETS) {
    if (now - lastSweepAtMs >= SWEEP_INTERVAL_MS) {
      lastSweepAtMs = now;
      for (const [k, entry] of memoryBuckets.entries()) {
        if (entry.expiresAt <= now) memoryBuckets.delete(k);
      }
    }
    if (memoryBuckets.size >= MAX_MEMORY_BUCKETS) {
      const oldest = memoryBuckets.keys().next().value;
      if (oldest) memoryBuckets.delete(oldest);
    }
  }

  memoryBuckets.set(memKey, { count: 1, expiresAt });
  return { allowed: true, remaining: Math.max(0, limit - 1), resetAt };
}

/** Clears the in-memory rate-limit store (for tests). */
export function resetMemoryRateLimits(): void {
  memoryBuckets.clear();
  lastSweepAtMs = 0;
}

/**
 * Enforces a rate limit atomically via `increment_rate_limit` RPC.
 * Fails closed (`allowed: false`) on database errors so outages cannot bypass limits.
 */
export async function checkRateLimit(
  key: string,
  action: string,
  limit: number,
  windowMinutes: number,
): Promise<RateLimitResult> {
  const url = process.env.SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) {
    return checkMemoryRateLimit(key, action, limit, windowMinutes);
  }

  const { bucketStartMs, expiresAt } = getBucketWindow(windowMinutes);
  const bucket = new Date(bucketStartMs).toISOString();
  const resetAt = new Date(expiresAt);

  try {
    const supabaseAdmin = getAdminClient(url, serviceKey);

    const { data, error } = await (
      supabaseAdmin as unknown as {
        rpc: (
          fn: string,
          args: Record<string, unknown>,
        ) => Promise<{
          data: Array<{ allowed: boolean; current_count: number }> | null;
          error: { code?: string; message: string } | null;
        }>;
      }
    ).rpc("increment_rate_limit", {
      p_key: key,
      p_action: action,
      p_bucket: bucket,
      p_limit: limit,
    });

    if (error && isMissingRateLimitRpcError(error.code, error.message)) {
      console.warn(
        "Rate limit RPC increment_rate_limit missing in database; enforcing in-memory fallback:",
        error.message,
      );
      return checkMemoryRateLimit(key, action, limit, windowMinutes);
    }

    if (error || !Array.isArray(data) || data.length === 0) {
      // Fail closed on unexpected database errors
      console.error("Rate limit RPC error (failing closed):", error?.message ?? "empty response");
      return { allowed: false, remaining: 0, resetAt };
    }

    const row = data[0];
    return {
      allowed: Boolean(row.allowed),
      remaining: Math.max(0, limit - row.current_count),
      resetAt,
    };
  } catch (err) {
    console.error("Rate limit unexpected failure (failing closed):", err);
    return { allowed: false, remaining: 0, resetAt };
  }
}
