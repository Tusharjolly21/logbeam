export interface RateLimiter {
  /** Counts one request for `key`. Returns 0 when allowed, else seconds until the next request may pass. */
  hit(key: string): number;
}

/**
 * Fixed-window limiter kept in process memory. Good enough for one instance and for self-hosting;
 * a multi-instance cloud deploy should pass a shared (e.g. Redis) implementation instead.
 */
export function createMemoryRateLimiter(max = 120, windowMs = 60_000, now: () => number = Date.now): RateLimiter {
  const windows = new Map<string, { start: number; count: number }>();
  return {
    hit(key) {
      const t = now();
      let w = windows.get(key);
      if (!w || t - w.start >= windowMs) {
        if (windows.size > 10_000) for (const [k, v] of windows) if (t - v.start >= windowMs) windows.delete(k);
        w = { start: t, count: 0 };
        windows.set(key, w);
      }
      w.count++;
      return w.count <= max ? 0 : Math.ceil((w.start + windowMs - t) / 1000);
    },
  };
}
