import type { DateRange } from "../range";
import type { Filter } from "./filters";
import type { StatsSource } from "./types";

/**
 * A view of a store that answers each distinct summary and breakdown question once per request, so two cards that
 * read the same rows (the overview's "Things to know" and "Why did it change?") share one query. Results are kept for
 * the life of the object only: make one per page render, never share one across requests.
 */
export function memoizeReads<T extends StatsSource>(store: T): T {
  const cache = new Map<string, Promise<unknown>>();
  const range = (r: DateRange) => `${r.start.toISOString()}/${r.end.toISOString()}/${r.timeZone}/${r.interval}`;
  const once = <R>(key: string, read: () => Promise<R>): Promise<R> => {
    let hit = cache.get(key) as Promise<R> | undefined;
    if (!hit) {
      hit = read();
      cache.set(key, hit);
      // A failed read is not kept: the next caller asks again.
      hit.catch(() => cache.delete(key));
    }
    return hit;
  };
  const summary: StatsSource["summary"] = (siteId, r, filters = []) =>
    once(`s|${siteId}|${range(r)}|${JSON.stringify(filters)}`, () => store.summary(siteId, r, filters));
  const breakdown: StatsSource["breakdown"] = (siteId, r, dimension, limit, filters: readonly Filter[] = []) =>
    once(`b|${siteId}|${range(r)}|${dimension}|${limit}|${JSON.stringify(filters)}`, () => store.breakdown(siteId, r, dimension, limit, filters));
  return new Proxy(store, {
    get(target, prop, receiver) {
      if (prop === "summary") return summary;
      if (prop === "breakdown") return breakdown;
      const value = Reflect.get(target, prop, receiver);
      return typeof value === "function" ? value.bind(target) : value;
    },
  });
}
