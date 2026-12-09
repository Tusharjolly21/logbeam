import type { LiveEvent, RealtimeSource, VisitorContext } from "./types";

/**
 * What the live feed knows about a visitor beyond their events: the signed-in person behind them
 * (Product mode with identify), and how many visits they have made lately. Looked up in one batch
 * for the visitors in a snapshot's feed.
 */
export interface VisitorContextSource {
  lookup(siteId: string, visitorIds: readonly string[], now: Date): Promise<Map<string, VisitorContext>>;
}

/**
 * A realtime source whose feed events carry each visitor's context. A lookup failure only costs the
 * extra detail: the snapshot itself is still returned.
 */
export function withVisitorContext(source: RealtimeSource, context: VisitorContextSource): RealtimeSource {
  return {
    async snapshot(siteId, now, options) {
      const snap = await source.snapshot(siteId, now, options);
      const ids = [...new Set(snap.feed.map((e) => e.visitorId))];
      if (ids.length === 0) return snap;
      let found: Map<string, VisitorContext>;
      try {
        found = await context.lookup(siteId, ids, now);
      } catch (e) {
        console.error("realtime visitor context failed", e);
        return snap;
      }
      return { ...snap, feed: snap.feed.map((e): LiveEvent => ({ ...e, ...found.get(e.visitorId) })) };
    },
  };
}

/**
 * Remembers lookups for a while, so a feed polled every few seconds only asks about visitors it
 * has not seen lately. Entries expire after `ttlMs`; the oldest go first past `max`.
 */
export class CachedVisitorContext implements VisitorContextSource {
  private readonly cache = new Map<string, { at: number; value: VisitorContext }>();

  constructor(
    private readonly inner: VisitorContextSource,
    private readonly ttlMs = 5 * 60_000,
    private readonly max = 5_000,
  ) {}

  async lookup(siteId: string, visitorIds: readonly string[], now: Date): Promise<Map<string, VisitorContext>> {
    const t = now.getTime();
    const out = new Map<string, VisitorContext>();
    const missing: string[] = [];
    for (const id of visitorIds) {
      const hit = this.cache.get(`${siteId}\n${id}`);
      if (hit && t - hit.at < this.ttlMs) out.set(id, hit.value);
      else missing.push(id);
    }
    if (missing.length === 0) return out;
    const fresh = await this.inner.lookup(siteId, missing, now);
    for (const id of missing) {
      const value = fresh.get(id) ?? {};
      out.set(id, value);
      const key = `${siteId}\n${id}`;
      this.cache.delete(key);
      this.cache.set(key, { at: t, value });
    }
    while (this.cache.size > this.max) this.cache.delete(this.cache.keys().next().value!);
    return out;
  }
}

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619) >>> 0;
  return h;
}

/**
 * Sample-data context: about four in ten visitors have been before, and about one in seven is a
 * signed-in person picked from `people` (the sample People list), always the same for one visitor.
 */
export class DemoVisitorContext implements VisitorContextSource {
  constructor(private readonly people: () => Promise<readonly { id: string; name: string }[]>) {}

  async lookup(_siteId: string, visitorIds: readonly string[]): Promise<Map<string, VisitorContext>> {
    const people = await this.people();
    const out = new Map<string, VisitorContext>();
    for (const id of visitorIds) {
      const h = hash(id);
      const visits = h % 10 < 4 ? 2 + (h >>> 4) % 5 : 1;
      const person = people.length > 0 && (h >>> 8) % 7 === 0 ? people[(h >>> 12) % people.length] : undefined;
      out.set(id, person ? { visits, person: { ...person } } : { visits });
    }
    return out;
  }
}
