import type { SearchAnalytics, SearchResult } from "./types";

/** How long Google's answer to the same question is reused. Search Console data moves a few times a day at most. */
export const CACHE_TTL_MS = 10 * 60_000;
const MAX_ENTRIES = 400;

export interface ResultCache {
  get(key: string, now: number): Promise<SearchResult> | undefined;
  set(key: string, value: Promise<SearchResult>, now: number): void;
  delete(key: string): void;
}

/** In-process cache of answers (one per server process or Worker isolate). Keeps the promise, so a page's parallel asks share one call. */
export function createResultCache(ttlMs = CACHE_TTL_MS, max = MAX_ENTRIES): ResultCache {
  const entries = new Map<string, { value: Promise<SearchResult>; at: number }>();
  return {
    get(key, now) {
      const hit = entries.get(key);
      if (!hit) return undefined;
      if (now - hit.at > ttlMs) {
        entries.delete(key);
        return undefined;
      }
      return hit.value;
    },
    set(key, value, now) {
      entries.delete(key);
      entries.set(key, { value, at: now });
      // Oldest first: Map keeps insertion order.
      while (entries.size > max) entries.delete(entries.keys().next().value!);
    },
    delete(key) {
      entries.delete(key);
    },
  };
}

/** Wraps a source so the same question about the same property within the TTL is asked of Google once. Failures are not kept. */
export function cached(source: SearchAnalytics, scopeKey: string, cache: ResultCache, now: () => number = Date.now): SearchAnalytics {
  return {
    query(q) {
      const key = `${scopeKey}|${JSON.stringify(q)}`;
      const hit = cache.get(key, now());
      if (hit) return hit;
      const value = source.query(q);
      cache.set(key, value, now());
      value.catch(() => cache.delete(key));
      return value;
    },
  };
}
