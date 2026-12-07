import { createHash, randomBytes } from "node:crypto";
import type { Site, SiteStore } from "./types";

/**
 * A site's revenue key is a secret, unlike the public project key: it lets a server record
 * purchases and refunds. It looks like `lb_rev_<43 base64url chars>` (256 bits), so secret
 * scanners can recognize a leak. Only a SHA-256 hash is stored; the key is shown once.
 */
export const REVENUE_KEY_PREFIX = "lb_rev_";
const KEY_RE = /^lb_rev_[A-Za-z0-9_-]{43}$/;
const DISPLAY_CHARS = 4;

export const newRevenueKey = (): string => REVENUE_KEY_PREFIX + randomBytes(32).toString("base64url");
export const hashRevenueKey = (key: string): string => createHash("sha256").update(key).digest("hex");
export const looksLikeRevenueKey = (value: string): boolean => KEY_RE.test(value);
/** Start of the key that is safe to show later, e.g. "lb_rev_aB3x". */
export const revenueKeyPrefix = (key: string): string => key.slice(0, REVENUE_KEY_PREFIX.length + DISPLAY_CHARS);

export interface RevenueKeyInfo {
  prefix: string;
  createdAt: Date;
}

/** Persistence port for revenue keys: one per site, replaced when rotated. */
export interface RevenueKeyStore {
  /** Stores the hash as the site's key, replacing any earlier one. */
  set(siteId: string, hash: string, prefix: string): Promise<void>;
  /** The site a key hash belongs to. */
  getSiteByHash(hash: string): Promise<Pick<Site, "id" | "mode" | "allowedOrigins"> | null>;
  info(siteId: string): Promise<RevenueKeyInfo | null>;
  /** True when a key existed. */
  remove(siteId: string): Promise<boolean>;
}

/** Adapts a key store to what `createSiteLookup` reads, so the collector caches revenue keys like project keys. */
export function revenueKeyLookupSource(keys: Pick<RevenueKeyStore, "getSiteByHash">) {
  return { getByPublicKey: (key: string) => keys.getSiteByHash(hashRevenueKey(key)) };
}

export type RevenueKeyError = "not_found";
export type RevenueKeyResult<T> = { ok: true; value: T } | { ok: false; error: RevenueKeyError };

/** What rotate, status and revoke need from a key store. Revenue and crawler keys share it. */
export type KeyManagementStore = Pick<RevenueKeyStore, "set" | "info" | "remove">;

/** Rotate, status and revoke for one secret key per site, shared by every kind of server key. */
export function createSiteKeyService(sites: Pick<SiteStore, "get">, keys: KeyManagementStore, generate: () => string, prefixOf: (key: string) => string) {
  return {
    /** Makes a new key for the site, which stops the old one. The only time the key is returned. */
    async rotate(workspaceId: string, siteId: string): Promise<RevenueKeyResult<{ key: string; prefix: string }>> {
      if (!(await sites.get(workspaceId, siteId))) return { ok: false, error: "not_found" };
      const key = generate();
      const prefix = prefixOf(key);
      await keys.set(siteId, hashRevenueKey(key), prefix);
      return { ok: true, value: { key, prefix } };
    },

    async status(workspaceId: string, siteId: string): Promise<RevenueKeyResult<RevenueKeyInfo | null>> {
      if (!(await sites.get(workspaceId, siteId))) return { ok: false, error: "not_found" };
      return { ok: true, value: await keys.info(siteId) };
    },

    async revoke(workspaceId: string, siteId: string): Promise<RevenueKeyResult<true>> {
      if (!(await sites.get(workspaceId, siteId))) return { ok: false, error: "not_found" };
      await keys.remove(siteId);
      return { ok: true, value: true };
    },
  };
}

export function createRevenueKeyService(sites: Pick<SiteStore, "get">, keys: RevenueKeyStore) {
  return createSiteKeyService(sites, keys, newRevenueKey, revenueKeyPrefix);
}

export type RevenueKeyService = ReturnType<typeof createRevenueKeyService>;

/** For tests and demo mode. `findSite` resolves a site id, so a deleted site's key stops working. */
export function createMemoryRevenueKeyStore(
  findSite: (siteId: string) => Promise<Pick<Site, "id" | "mode" | "allowedOrigins"> | null>,
  now: () => Date = () => new Date(),
): RevenueKeyStore {
  const byHash = new Map<string, { siteId: string; prefix: string; createdAt: Date }>();
  const forSite = (siteId: string) => [...byHash].filter(([, v]) => v.siteId === siteId);
  return {
    async set(siteId, hash, prefix) {
      for (const [h] of forSite(siteId)) byHash.delete(h);
      byHash.set(hash, { siteId, prefix, createdAt: now() });
    },
    async getSiteByHash(hash) {
      const hit = byHash.get(hash);
      return hit ? findSite(hit.siteId) : null;
    },
    async info(siteId) {
      const [first] = forSite(siteId);
      return first ? { prefix: first[1].prefix, createdAt: first[1].createdAt } : null;
    },
    async remove(siteId) {
      const hits = forSite(siteId);
      for (const [h] of hits) byHash.delete(h);
      return hits.length > 0;
    },
  };
}
