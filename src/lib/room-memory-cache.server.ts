/**
 * Bounded, ephemeral in-memory TTL cache for BYOK sanctuary content.
 * Keeps reader traffic ultra-fast without permanently storing BYOK chapters
 * or character personas in the Main DB.
 */

const MAX_CACHE_ENTRIES = 100;
const DEFAULT_TTL_MS = 120_000;

type CacheEntry<T> = {
  value: T;
  expiresAt: number;
};

const memoryCache = new Map<string, CacheEntry<unknown>>();
const inFlightRequests = new Map<string, Promise<unknown>>();
let cacheHits = 0;
let cacheMisses = 0;

function evictIfNeeded(): void {
  if (memoryCache.size < MAX_CACHE_ENTRIES) return;
  const now = Date.now();
  for (const [k, entry] of memoryCache.entries()) {
    if (entry.expiresAt <= now) memoryCache.delete(k);
  }
  while (memoryCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = memoryCache.keys().next().value;
    if (!oldestKey) break;
    memoryCache.delete(oldestKey);
  }
}

/**
 * Returns a cached value if fresh, or executes `fetcher` (deduplicating concurrent
 * in-flight requests for the same key) and caches the result for `ttlMs`.
 * Failed fetches are never cached.
 */
export async function getOrStreamFromMemory<T>(
  key: string,
  fetcher: () => Promise<T>,
  ttlMs = DEFAULT_TTL_MS,
): Promise<T> {
  const existing = memoryCache.get(key);
  if (existing && existing.expiresAt > Date.now()) {
    cacheHits += 1;
    return existing.value as T;
  }
  cacheMisses += 1;

  const activeFlight = inFlightRequests.get(key);
  if (activeFlight) {
    return activeFlight as Promise<T>;
  }

  const promise = (async () => {
    try {
      const value = await fetcher();
      evictIfNeeded();
      memoryCache.set(key, { value, expiresAt: Date.now() + ttlMs });
      return value;
    } finally {
      inFlightRequests.delete(key);
    }
  })();

  inFlightRequests.set(key, promise);
  return promise;
}

/** Invalidates all ephemeral cache entries associated with a sanctuary slug or ID. */
export function invalidateRoomMemoryCache(roomSlugOrId: string): void {
  const prefix = `room:${roomSlugOrId}:`;
  for (const key of Array.from(memoryCache.keys())) {
    if (key.startsWith(prefix)) {
      memoryCache.delete(key);
    }
  }
}

/** Clears the entire ephemeral cache (primarily for isolated tests). */
export function clearRoomMemoryCache(): void {
  memoryCache.clear();
  inFlightRequests.clear();
  cacheHits = 0;
  cacheMisses = 0;
}

/** Returns current ephemeral cache entry count (useful for diagnostics/tests). */
export function getMemoryCacheSize(): number {
  return memoryCache.size;
}

/** Returns lightweight cache hit/miss observability metrics. */
export function getRoomMemoryCacheStats(): {
  size: number;
  maxEntries: number;
  hits: number;
  misses: number;
  hitRate: number;
} {
  const total = cacheHits + cacheMisses;
  return {
    size: memoryCache.size,
    maxEntries: MAX_CACHE_ENTRIES,
    hits: cacheHits,
    misses: cacheMisses,
    hitRate: total === 0 ? 0 : Number((cacheHits / total).toFixed(4)),
  };
}
