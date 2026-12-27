/**
 * Singleflight (request coalescing) + short-lived TTL cache to prevent thundering herds
 * on identical concurrent reads.
 */

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

const inflight = new Map<string, Promise<unknown>>();
const cache = new Map<string, CacheEntry<unknown>>();

export async function singleflight<T>(
  key: string,
  fn: () => Promise<T>,
  options?: { ttlMs?: number },
): Promise<T> {
  const ttlMs = options?.ttlMs ?? 0;
  const now = Date.now();

  if (ttlMs > 0) {
    const cached = cache.get(key);
    if (cached && cached.expiresAt > now) {
      return cached.value as T;
    }
    if (cached) {
      cache.delete(key);
    }
  }

  const existing = inflight.get(key);
  if (existing) {
    return existing as Promise<T>;
  }

  const promise = fn()
    .then((result) => {
      if (ttlMs > 0) {
        cache.set(key, { value: result, expiresAt: Date.now() + ttlMs });
      }
      return result;
    })
    .finally(() => {
      inflight.delete(key);
    });

  inflight.set(key, promise);
  return promise;
}

export function invalidateSingleflight(prefixOrKey?: string): void {
  if (prefixOrKey === undefined) {
    cache.clear();
    return;
  }
  for (const key of cache.keys()) {
    if (key === prefixOrKey || key.startsWith(prefixOrKey)) {
      cache.delete(key);
    }
  }
}

export function getSingleflightStats(): { inflightCount: number; cacheSize: number } {
  return {
    inflightCount: inflight.size,
    cacheSize: cache.size,
  };
}
