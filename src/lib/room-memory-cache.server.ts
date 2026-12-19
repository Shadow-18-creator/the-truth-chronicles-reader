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
 * Returns a cached value if fresh, or executes `fetcher` and caches the result
 * in temporary server memory for `ttlMs`.
 */
export async function getOrStreamFromMemory<T>(
  key: string,
  fetcher: () => Promise<T>,
  ttlMs = DEFAULT_TTL_MS,
): Promise<T> {
  const existing = memoryCache.get(key);
  if (existing && existing.expiresAt > Date.now()) {
    return existing.value as T;
  }

  const value = await fetcher();
  evictIfNeeded();
  memoryCache.set(key, { value, expiresAt: Date.now() + ttlMs });
  return value;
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

/** Returns current ephemeral cache entry count (useful for diagnostics/tests). */
export function getMemoryCacheSize(): number {
  return memoryCache.size;
}
