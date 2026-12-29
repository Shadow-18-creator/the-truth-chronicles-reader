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

function getBucket(windowMinutes: number): Date {
  const now = new Date();
  const epoch = Math.floor(now.getTime() / 1000 / 60 / windowMinutes);
  return new Date(epoch * windowMinutes * 60 * 1000);
}

/**
 * Synchronous in-process atomic bucket check used when `SUPABASE_SERVICE_ROLE_KEY`
 * is absent (e.g. local dev/tests) without failing open.
 */
export function checkMemoryRateLimit(
  key: string,
  action: string,
  limit: number,
  windowMinutes: number,
): RateLimitResult {
  const bucketDate = getBucket(windowMinutes);
  const resetAt = new Date(bucketDate.getTime() + windowMinutes * 60 * 1000);
  const memKey = `${key}:${action}:${bucketDate.toISOString()}`;

  const now = Date.now();
  if (memoryBuckets.size > 5000) {
    for (const [k, entry] of memoryBuckets.entries()) {
      if (entry.expiresAt <= now) memoryBuckets.delete(k);
    }
  }

  const existing = memoryBuckets.get(memKey);
  const current = existing && existing.expiresAt > now ? existing.count : 0;
  if (current >= limit) {
    return { allowed: false, remaining: 0, resetAt };
  }

  const next = current + 1;
  memoryBuckets.set(memKey, { count: next, expiresAt: resetAt.getTime() });
  return { allowed: true, remaining: Math.max(0, limit - next), resetAt };
}

/** Clears the in-memory rate-limit store (for tests). */
export function resetMemoryRateLimits(): void {
  memoryBuckets.clear();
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

  const bucketDate = getBucket(windowMinutes);
  const bucket = bucketDate.toISOString();
  const resetAt = new Date(bucketDate.getTime() + windowMinutes * 60 * 1000);

  try {
    const supabaseAdmin = createClient<Database>(url, serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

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
