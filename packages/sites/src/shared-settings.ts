import { compileExclusions, NO_EXCLUSIONS, type Exclusion, type ExclusionStore } from "./exclusions";
import type { CollectorSite, SiteByKey } from "./lookup";
import type { CollectionMode, SiteStore } from "./types";

/**
 * A copy of each site's collection settings outside Postgres (Cloudflare KV in production), shared by every collector
 * instance. The website writes it whenever a site or its exclusion rules change, so the collector normally never asks
 * Postgres: visits keep being counted while the database is down, and a steady trickle of them does not keep a
 * database that bills by the minute awake.
 */
export interface SiteSettings {
  id: string;
  mode: CollectionMode;
  allowedOrigins: string[];
  timezone: string;
  rules: Exclusion[];
}

export interface SharedSettings {
  /** Null for a deleted site, whose tag may keep sending for months. */
  settings: SiteSettings | null;
  /** When it was read from Postgres, ms since epoch. */
  savedAt: number;
}

/** Port for the shared copy, by public project key. */
export interface SharedSettingsStore {
  get(publicKey: string): Promise<SharedSettings | null>;
  put(publicKey: string, value: SharedSettings): Promise<void>;
}

/** The slice of a Cloudflare KV namespace LogBeam uses. */
export interface KvNamespace {
  get(key: string): Promise<string | null>;
  put(key: string, value: string, options?: { expirationTtl?: number }): Promise<void>;
}

/** Bump when SiteSettings changes shape, so an older copy is ignored rather than misread. */
const KV_PREFIX = "site:v1:";

export function createKvSharedSettings(kv: KvNamespace): SharedSettingsStore {
  return {
    async get(publicKey) {
      const raw = await kv.get(KV_PREFIX + publicKey);
      return raw ? (JSON.parse(raw) as SharedSettings) : null;
    },
    put: (publicKey, value) => kv.put(KV_PREFIX + publicKey, JSON.stringify(value)),
  };
}

/** One site's settings as Postgres has them now; null for an unknown key. */
export async function readSiteSettings(sites: SiteByKey, exclusions: Pick<ExclusionStore, "list"> | undefined, publicKey: string): Promise<SiteSettings | null> {
  const s = await sites.getByPublicKey(publicKey);
  if (!s) return null;
  const rules = exclusions ? await exclusions.list(s.id) : [];
  return {
    id: s.id,
    mode: s.mode,
    allowedOrigins: [...s.allowedOrigins],
    timezone: s.timezone ?? "UTC",
    rules: rules.map(({ kind, value }) => ({ kind, value })),
  };
}

export function toCollectorSite({ rules, ...site }: SiteSettings): CollectorSite {
  return { ...site, exclusions: rules.length ? compileExclusions(rules) : NO_EXCLUSIONS };
}

export interface SettingsPublisher {
  /** Writes the site's current settings to the shared copy, if they differ from it. */
  changed(siteId: string): Promise<void>;
  /** Marks a deleted site's key, so its tag is refused without a database query. */
  removed(publicKey: string): Promise<void>;
}

export interface SettingsPublisherDeps {
  sites: Pick<SiteStore, "getById" | "getByPublicKey">;
  exclusions: Pick<ExclusionStore, "list">;
  shared: SharedSettingsStore;
  now?: () => number;
  onError?: (err: unknown) => void;
}

/**
 * The website's side of the shared copy. Never throws: the change is already saved in Postgres, and the collector
 * reads that again by itself within SHARED_SETTINGS_TTL_MS.
 */
export function createSettingsPublisher({ sites, exclusions, shared, now = Date.now, onError }: SettingsPublisherDeps): SettingsPublisher {
  return {
    async changed(siteId) {
      try {
        const key = (await sites.getById(siteId))?.publicKey;
        if (!key) return;
        const [settings, kept] = await Promise.all([readSiteSettings(sites, exclusions, key), shared.get(key)]);
        // An open dashboard renews its own-visit rule every few minutes, which changes nothing the collector uses.
        if (kept && JSON.stringify(kept.settings) === JSON.stringify(settings)) return;
        await shared.put(key, { settings, savedAt: now() });
      } catch (err) {
        onError?.(err);
      }
    },
    async removed(publicKey) {
      try {
        await shared.put(publicKey, { settings: null, savedAt: now() });
      } catch (err) {
        onError?.(err);
      }
    },
  };
}

/** A site store that tells the publisher about every change the collector must follow. */
export function publishSiteChanges<S extends SiteStore>(store: S, publisher: () => SettingsPublisher | null): S {
  const after = async (siteId: string, saved: boolean) => {
    if (saved) await publisher()?.changed(siteId);
    return saved;
  };
  return {
    ...store,
    updateSettings: async (ws, id, patch) => after(id, await store.updateSettings(ws, id, patch)),
    setTimeZone: async (ws, id, zone) => after(id, await store.setTimeZone(ws, id, zone)),
    async delete(ws, id) {
      const p = publisher();
      const site = p ? await store.get(ws, id) : null;
      const gone = await store.delete(ws, id);
      if (gone && site) await p?.removed(site.publicKey);
      return gone;
    },
  };
}

/** An exclusion store that tells the publisher about every change to a site's rules. */
export function publishExclusionChanges(store: ExclusionStore, publisher: () => SettingsPublisher | null): ExclusionStore {
  return {
    ...store,
    async add(siteId, exclusion) {
      const r = await store.add(siteId, exclusion);
      if (r.ok) await publisher()?.changed(siteId);
      return r;
    },
    async remove(siteId, id) {
      const removed = await store.remove(siteId, id);
      if (removed) await publisher()?.changed(siteId);
      return removed;
    },
    async setAuto(siteId, on) {
      await store.setAuto(siteId, on);
      await publisher()?.changed(siteId);
    },
    async noteAuto(siteIds, rule) {
      const covered = await store.noteAuto(siteIds, rule);
      const p = publisher();
      if (p) await Promise.all(covered.map((id) => p.changed(id)));
      return covered;
    },
  };
}
