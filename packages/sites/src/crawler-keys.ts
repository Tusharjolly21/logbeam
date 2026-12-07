import { randomBytes } from "node:crypto";
import { createSiteKeyService, type KeyManagementStore, type RevenueKeyInfo } from "./revenue-keys";
import type { SiteStore } from "./types";

/**
 * A site's crawler key is a secret that lets the site's server report AI crawler requests to the
 * crawler service (services/crawlerd). It looks like `lb_crawl_<43 base64url chars>` and is stored
 * hashed with SHA-256, exactly like the revenue key, so one hash function covers both.
 */
export const CRAWLER_KEY_PREFIX = "lb_crawl_";
const KEY_RE = /^lb_crawl_[A-Za-z0-9_-]{43}$/;
const DISPLAY_CHARS = 4;

export const newCrawlerKey = (): string => CRAWLER_KEY_PREFIX + randomBytes(32).toString("base64url");
export const looksLikeCrawlerKey = (value: string): boolean => KEY_RE.test(value);
/** Start of the key that is safe to show later, e.g. "lb_crawl_aB3x". */
export const crawlerKeyPrefix = (key: string): string => key.slice(0, CRAWLER_KEY_PREFIX.length + DISPLAY_CHARS);

export type CrawlerKeyStore = KeyManagementStore;
export type CrawlerKeyInfo = RevenueKeyInfo;

export function createCrawlerKeyService(sites: Pick<SiteStore, "get">, keys: CrawlerKeyStore) {
  return createSiteKeyService(sites, keys, newCrawlerKey, crawlerKeyPrefix);
}

export type CrawlerKeyService = ReturnType<typeof createCrawlerKeyService>;

/** For tests and demo mode. */
export function createMemoryCrawlerKeyStore(now: () => Date = () => new Date()): CrawlerKeyStore {
  const bySite = new Map<string, { hash: string; prefix: string; createdAt: Date }>();
  return {
    async set(siteId, hash, prefix) {
      bySite.set(siteId, { hash, prefix, createdAt: now() });
    },
    async info(siteId) {
      const hit = bySite.get(siteId);
      return hit ? { prefix: hit.prefix, createdAt: hit.createdAt } : null;
    },
    async remove(siteId) {
      return bySite.delete(siteId);
    },
  };
}
