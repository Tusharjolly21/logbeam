import { describe, expect, it } from "vitest";
import {
  CRAWLER_KEY_PREFIX,
  createCrawlerKeyService,
  createMemoryCrawlerKeyStore,
  createMemorySiteStore,
  createSiteService,
  crawlerKeyPrefix,
  hashRevenueKey,
  looksLikeCrawlerKey,
  looksLikeRevenueKey,
  newCrawlerKey,
} from "./index";

async function setup() {
  const sites = createMemorySiteStore();
  const made = await createSiteService(sites).create("w1", { domain: "example.com" }, { maxSites: 5 });
  if (!made.ok) throw new Error("setup");
  return { siteId: made.value.id, keys: createCrawlerKeyService(sites, createMemoryCrawlerKeyStore()) };
}

describe("crawler keys", () => {
  it("looks like lb_crawl_ plus 43 characters, and is not a revenue key", () => {
    const key = newCrawlerKey();
    expect(key.startsWith(CRAWLER_KEY_PREFIX)).toBe(true);
    expect(looksLikeCrawlerKey(key)).toBe(true);
    expect(looksLikeRevenueKey(key)).toBe(false);
    expect(looksLikeCrawlerKey("lb_rev_" + key.slice(CRAWLER_KEY_PREFIX.length))).toBe(false);
    expect(looksLikeCrawlerKey(key + "x")).toBe(false);
    expect(newCrawlerKey()).not.toBe(key);
    expect(crawlerKeyPrefix(key)).toBe(key.slice(0, 13));
  });

  // The Go crawler service hashes with sha256 hex too. This digest is what `printf lb_crawl_test | sha256sum` prints,
  // and the same constant is asserted in services/crawlerd/internal/store/postgres_test.go.
  it("hashes the way the Go crawler service does", () => {
    expect(hashRevenueKey("lb_crawl_test")).toBe("b09953667e0d5771366180301e8c1a68b486094683ccec5ac1938396b0690cc4");
  });

  it("rotates, reports status and revokes, scoped to the workspace", async () => {
    const { siteId, keys } = await setup();
    expect(await keys.status("w1", siteId)).toEqual({ ok: true, value: null });
    const first = await keys.rotate("w1", siteId);
    if (!first.ok) throw new Error("rotate");
    expect(looksLikeCrawlerKey(first.value.key)).toBe(true);
    const status = await keys.status("w1", siteId);
    expect(status).toMatchObject({ ok: true, value: { prefix: first.value.prefix } });
    const second = await keys.rotate("w1", siteId);
    if (!second.ok) throw new Error("rotate");
    expect(second.value.key).not.toBe(first.value.key);
    expect(await keys.revoke("w1", siteId)).toEqual({ ok: true, value: true });
    expect(await keys.status("w1", siteId)).toEqual({ ok: true, value: null });
    expect(await keys.rotate("other", siteId)).toEqual({ ok: false, error: "not_found" });
    expect(await keys.status("w1", "missing")).toEqual({ ok: false, error: "not_found" });
  });
});
