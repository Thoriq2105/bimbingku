interface CacheEntry<T> {
  data: T;
  timestamp: number;
}

const memoryCache = new Map<string, CacheEntry<unknown>>();
const listeners = new Set<() => void>();

export function getCached<T>(key: string, maxAgeMs = 5 * 60 * 1000): T | null {
  const entry = memoryCache.get(key);
  if (!entry) return null;
  if (Date.now() - entry.timestamp > maxAgeMs) {
    memoryCache.delete(key);
    return null;
  }
  return entry.data as T;
}

export function setCached<T>(key: string, data: T): void {
  memoryCache.set(key, { data, timestamp: Date.now() });
}

export function invalidateCache(prefixes: string | string[]): void {
  const list = Array.isArray(prefixes) ? prefixes : [prefixes];
  for (const key of Array.from(memoryCache.keys())) {
    if (list.some((prefix) => key.startsWith(prefix))) {
      memoryCache.delete(key);
    }
  }
  listeners.forEach((cb) => cb());
}

export function clearAllCache(): void {
  memoryCache.clear();
  listeners.forEach((cb) => cb());
}

export function subscribeCacheInvalidation(cb: () => void): () => void {
  listeners.add(cb);
  return () => listeners.delete(cb);
}
