import { describe, expect, it, vi } from "vitest";
import {
  createMemoryRevenueKeyStore,
  createMemorySiteStore,
  createRevenueKeyService,
  createSiteLookup,
  createSiteService,
  hashRevenueKey,
  looksLikeRevenueKey,
  newRevenueKey,
  revenueKeyLookupSource,
  revenueKeyPrefix,
} from "./index";

async function setup() {
  const sites = createMemorySiteStore();
  const svc = createSiteService(sites);
  const made = await svc.create("w1", { domain: "shop.example.com", mode: "product" }, { maxSites: 5 });
  if (!made.ok) throw new Error("setup");
  const site = made.value;
  const store = createMemoryRevenueKeyStore(async (id) => {
    const s = (await sites.listSiteIds("w1")).includes(id) ? await sites.get("w1", id) : null;
    return s ? { id: s.id, mode: s.mode, allowedOrigins: s.allowedOrigins } : null;
  });
  return { sites, svc, site, store, keys: createRevenueKeyService(sites, store) };
}

describe("revenue keys", () => {
  it("makes keys that scanners can recognize and that are never stored as is", () => {
    const key = newRevenueKey();
    expect(looksLikeRevenueKey(key)).toBe(true);
    expect(key.startsWith("lb_rev_")).toBe(true);
    expect(newRevenueKey()).not.toBe(key);
    expect(hashRevenueKey(key)).toMatch(/^[0-9a-f]{64}$/);
    expect(hashRevenueKey(key)).not.toContain(key);
    expect(revenueKeyPrefix(key)).toBe(key.slice(0, 11));
  });

  it("rejects keys of the wrong shape, including a public project key", () => {
    expect(looksLikeRevenueKey("lb_live_AAAAAAAAAAAAAAAAAAAAAAAA")).toBe(false);
    expect(looksLikeRevenueKey("lb_rev_short")).toBe(false);
    expect(looksLikeRevenueKey("")).toBe(false);
  });

  it("returns the key once and then only its prefix", async () => {
    const { keys, site } = await setup();
    expect(await keys.status("w1", site.id)).toEqual({ ok: true, value: null });
    const r = await keys.rotate("w1", site.id);
    if (!r.ok) throw new Error("rotate");
    const status = await keys.status("w1", site.id);
    expect(status).toMatchObject({ ok: true, value: { prefix: r.value.prefix } });
    expect(JSON.stringify(status)).not.toContain(r.value.key);
  });

  it("finds the site by key, and rotating stops the old key", async () => {
    const { keys, store, site } = await setup();
    const first = await keys.rotate("w1", site.id);
    const second = await keys.rotate("w1", site.id);
    if (!first.ok || !second.ok) throw new Error("rotate");
    expect(await store.getSiteByHash(hashRevenueKey(first.value.key))).toBeNull();
    expect(await store.getSiteByHash(hashRevenueKey(second.value.key))).toMatchObject({ id: site.id, mode: "product" });
  });

  it("revokes", async () => {
    const { keys, store, site } = await setup();
    const r = await keys.rotate("w1", site.id);
    if (!r.ok) throw new Error("rotate");
    expect(await keys.revoke("w1", site.id)).toEqual({ ok: true, value: true });
    expect(await store.getSiteByHash(hashRevenueKey(r.value.key))).toBeNull();
    expect(await store.info(site.id)).toBeNull();
  });

  it("only lets the workspace that owns the site manage its key", async () => {
    const { keys, site } = await setup();
    expect(await keys.rotate("other", site.id)).toEqual({ ok: false, error: "not_found" });
    expect(await keys.status("other", site.id)).toEqual({ ok: false, error: "not_found" });
    expect(await keys.revoke("other", site.id)).toEqual({ ok: false, error: "not_found" });
  });

  it("stops working when the site is deleted", async () => {
    const { keys, store, svc, site } = await setup();
    const r = await keys.rotate("w1", site.id);
    if (!r.ok) throw new Error("rotate");
    await svc.remove("w1", site.id);
    expect(await store.getSiteByHash(hashRevenueKey(r.value.key))).toBeNull();
  });

  it("is cached by the collector's site lookup, which ignores keys of other shapes", async () => {
    const { keys, store, site } = await setup();
    const r = await keys.rotate("w1", site.id);
    if (!r.ok) throw new Error("rotate");
    const spy = vi.spyOn(store, "getSiteByHash");
    const lookup = createSiteLookup(revenueKeyLookupSource(store), { accepts: looksLikeRevenueKey });
    expect(await lookup.get(r.value.key)).toMatchObject({ id: site.id });
    expect(await lookup.get(r.value.key)).toMatchObject({ id: site.id });
    expect(spy).toHaveBeenCalledTimes(1);
    expect(await lookup.get("lb_live_AAAAAAAAAAAAAAAAAAAAAAAA")).toBeNull();
    expect(spy).toHaveBeenCalledTimes(1);
  });
});
