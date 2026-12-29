import type { ExclusionMatcher, ExclusionStore } from "./exclusions";
import { readSiteSettings, toCollectorSite, type SharedSettings, type SharedSettingsStore } from "./shared-settings";
import type { CollectionMode, Site } from "./types";

/** What the collector needs to accept an event: matches CollectorDeps.getSite in apps/collector. */
export interface CollectorSite {
  id: string;
  mode: CollectionMode;
  allowedOrigins: string[];
  /** IANA zone whose midnight rotates Private mode visitor ids, so a "day" matches the dashboard's. */
  timezone: string;
  /** The site's exclusion rules, compiled (exclusions.ts). Cached with the site, so a new rule applies within the cache time. */
  exclusions: ExclusionMatcher;
}

/** Whatever can find a site by the key it was sent: the public project key, or a hashed secret key. */
export interface SiteByKey {
  getByPublicKey(key: string): Promise<(Pick<Site, "id" | "mode" | "allowedOrigins"> & { timezone?: string }) | null>;
}

export interface SiteLookupOptions {
  /** Cheap shape check; keys that fail it cannot exist, so they never reach the store. Defaults to the public project key shape. */
  accepts?: (key: string) => boolean;
  /** How long a found site is reused. A deleted site or changed origin takes effect within this. */
  ttlMs?: number;
  /** How long an unknown key is remembered, so random keys cannot hammer the database. */
  negativeTtlMs?: number;
  /** Bound on cached keys; the oldest entries are dropped first. */
  maxEntries?: number;
  now?: () => number;
  onError?: (err: unknown) => void;
  /** Where the site's exclusion rules come from; none means no rules (revenue keys, tests). */
  exclusions?: Pick<ExclusionStore, "list">;
  /** The copy every instance shares, asked before the store (shared-settings.ts). Without it each instance asks the store. */
  shared?: SharedSettingsStore;
  /** How old the shared copy may get before the store is read again, in case a change never reached it. */
  sharedTtlMs?: number;
}

/**
 * Twice a day: the website writes every change to the shared copy itself, so this only catches a write that failed and
 * automatic own-visit rules that lapsed.
 */
export const SHARED_SETTINGS_TTL_MS = 12 * 3_600_000;

type Entry = { site: CollectorSite | null; until: number };

/**
 * Cached project-key lookup for the collector, so events do not cost a database query each.
 * - Concurrent misses for the same key share one query.
 * - With a shared copy, an instance that does not know the key asks that first, and the database only when the copy is
 *   missing or old.
 * - If the database fails, the shared copy or the cached site is served even when expired (stale beats dropping
 *   events); with neither, the error is rethrown so the collector can answer 503 and the client retries.
 */
export function createSiteLookup(store: SiteByKey, opts: SiteLookupOptions = {}) {
  const ttl = opts.ttlMs ?? 60_000;
  const negativeTtl = opts.negativeTtlMs ?? 30_000;
  const max = opts.maxEntries ?? 10_000;
  const sharedTtl = opts.sharedTtlMs ?? SHARED_SETTINGS_TTL_MS;
  const now = opts.now ?? Date.now;
  const accepts = opts.accepts ?? ((key: string) => /^lb_live_[A-Za-z0-9_-]{16,64}$/.test(key));
  const cache = new Map<string, Entry>();
  const inflight = new Map<string, Promise<CollectorSite | null>>();

  function remember(key: string, site: CollectorSite | null) {
    cache.delete(key); // re-insert so Map order tracks recency
    cache.set(key, { site, until: now() + (site ? ttl : negativeTtl) });
    while (cache.size > max) cache.delete(cache.keys().next().value as string);
  }

  function keep(key: string, settings: SharedSettings["settings"]): CollectorSite | null {
    const site = settings && toCollectorSite(settings);
    remember(key, site);
    return site;
  }

  /** The shared copy only ever helps: when it fails, the lookup goes on as if there were none. */
  async function fromShared(key: string): Promise<SharedSettings | null> {
    try {
      return (await opts.shared?.get(key)) ?? null;
    } catch (err) {
      opts.onError?.(err);
      return null;
    }
  }

  async function share(key: string, value: SharedSettings): Promise<void> {
    try {
      await opts.shared?.put(key, value);
    } catch (err) {
      opts.onError?.(err);
    }
  }

  async function load(key: string): Promise<CollectorSite | null> {
    try {
      const shared = await fromShared(key);
      if (shared && now() - shared.savedAt < sharedTtl) return keep(key, shared.settings);
      try {
        const settings = await readSiteSettings(store, opts.exclusions, key);
        // An unknown key is only shared when it was a site before: keys nobody ever had must not fill the copy.
        if (settings || shared) await share(key, { settings, savedAt: now() });
        return keep(key, settings);
      } catch (err) {
        opts.onError?.(err);
        if (shared) return keep(key, shared.settings);
        const stale = cache.get(key);
        if (stale?.site) return stale.site;
        throw err;
      }
    } finally {
      inflight.delete(key);
    }
  }

  return {
    async get(publicKey: string): Promise<CollectorSite | null> {
      // Public keys are "lb_live_" + 24 chars; anything else cannot exist, so skip the database.
      if (!accepts(publicKey)) return null;
      const hit = cache.get(publicKey);
      if (hit && hit.until > now()) return hit.site;
      let p = inflight.get(publicKey);
      if (!p) {
        p = load(publicKey);
        inflight.set(publicKey, p);
      }
      return p;
    },
    /** Drop a key right away, e.g. after a site is deleted in the same process. */
    invalidate(publicKey: string): void {
      cache.delete(publicKey);
    },
    size: () => cache.size,
  };
}
