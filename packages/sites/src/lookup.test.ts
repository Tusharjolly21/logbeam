import { describe, expect, it, vi } from "vitest";
import { createMemoryExclusionStore, createMemorySiteStore, createSiteLookup, createSiteService, NO_EXCLUSIONS } from "./index";

async function setup() {
  const store = createMemorySiteStore();
  const svc = createSiteService(store);
  const r = await svc.create("w1", { domain: "example.com" }, { maxSites: 5 });
  if (!r.ok) throw new Error("setup");
  let t = 0;
  const spy = vi.spyOn(store, "getByPublicKey");
  return { store, svc, site: r.value, spy, now: () => t, advance: (ms: number) => (t += ms) };
}

describe("createSiteLookup", () => {
  it("returns the collector shape and caches hits", async () => {
    const { store, site, spy, now, advance } = await setup();
    const lookup = createSiteLookup(store, { ttlMs: 1000, now });
    const expected = { id: site.id, mode: "private", allowedOrigins: ["https://example.com", "https://www.example.com"], timezone: "UTC", exclusions: NO_EXCLUSIONS };
    expect(await lookup.get(site.publicKey)).toEqual(expected);
    expect(await lookup.get(site.publicKey)).toEqual(expected);
    expect(spy).toHaveBeenCalledTimes(1);
    advance(1001);
    await lookup.get(site.publicKey);
    expect(spy).toHaveBeenCalledTimes(2);
  });

  it("stops accepting a deleted site after the ttl", async () => {
    const { store, svc, site, now, advance } = await setup();
    const lookup = createSiteLookup(store, { ttlMs: 1000, now });
    expect(await lookup.get(site.publicKey)).not.toBeNull();
    await svc.remove("w1", site.id);
    expect(await lookup.get(site.publicKey)).not.toBeNull(); // still cached
    advance(1001);
    expect(await lookup.get(site.publicKey)).toBeNull();
  });

  it("picks up changed origins after the ttl", async () => {
    const { store, svc, site, now, advance } = await setup();
    const lookup = createSiteLookup(store, { ttlMs: 1000, now });
    await lookup.get(site.publicKey);
    await svc.update("w1", site.id, { name: "x", mode: "product", allowedOrigins: "https://shop.example.com" });
    advance(1001);
    expect(await lookup.get(site.publicKey)).toMatchObject({ mode: "product", allowedOrigins: ["https://shop.example.com"] });
  });

  it("caches unknown keys briefly and skips malformed keys entirely", async () => {
    const { store, spy, now, advance } = await setup();
    const lookup = createSiteLookup(store, { negativeTtlMs: 500, now });
    const unknown = "lb_live_AAAAAAAAAAAAAAAAAAAAAAAA";
    expect(await lookup.get(unknown)).toBeNull();
    expect(await lookup.get(unknown)).toBeNull();
    expect(spy).toHaveBeenCalledTimes(1);
    advance(501);
    await lookup.get(unknown);
    expect(spy).toHaveBeenCalledTimes(2);
    expect(await lookup.get("")).toBeNull();
    expect(await lookup.get("not-a-key")).toBeNull();
    expect(await lookup.get("lb_live_x'; DROP TABLE sites;--")).toBeNull();
    expect(spy).toHaveBeenCalledTimes(2);
  });

  it("shares one query between concurrent misses", async () => {
    const { store, site, spy } = await setup();
    const lookup = createSiteLookup(store);
    const all = await Promise.all(Array.from({ length: 20 }, () => lookup.get(site.publicKey)));
    expect(all.every((s) => s?.id === site.id)).toBe(true);
    expect(spy).toHaveBeenCalledTimes(1);
  });

  it("serves a stale site when the database fails, and throws with nothing cached", async () => {
    const { store, site, spy, now, advance } = await setup();
    const errors: unknown[] = [];
    const lookup = createSiteLookup(store, { ttlMs: 1000, now, onError: (e) => errors.push(e) });
    await lookup.get(site.publicKey);
    advance(5000);
    spy.mockRejectedValue(new Error("db down"));
    expect((await lookup.get(site.publicKey))?.id).toBe(site.id);
    await expect(lookup.get("lb_live_BBBBBBBBBBBBBBBBBBBBBBBB")).rejects.toThrow("db down");
    expect(errors).toHaveLength(2);
  });

  it("bounds the cache size", async () => {
    const { store } = await setup();
    const lookup = createSiteLookup(store, { maxEntries: 3 });
    for (let i = 0; i < 10; i++) await lookup.get(`lb_live_${String(i).padStart(24, "C")}`);
    expect(lookup.size()).toBe(3);
  });

  it("caches the site's exclusion rules with it, compiled", async () => {
    const { store, site, now, advance } = await setup();
    const rules = createMemoryExclusionStore();
    await rules.add(site.id, { kind: "path", value: "/admin/**" });
    const list = vi.spyOn(rules, "list");
    const lookup = createSiteLookup(store, { ttlMs: 1000, now, exclusions: rules });
    const found = (await lookup.get(site.publicKey))!;
    expect(found.exclusions.excludesPage({ path: "/admin/users", host: "example.com" })).toBe(true);
    expect(found.exclusions.excludesPage({ path: "/pricing", host: "example.com" })).toBe(false);
    await lookup.get(site.publicKey);
    expect(list).toHaveBeenCalledTimes(1);
    // A new rule applies once the cached site expires.
    await rules.add(site.id, { kind: "country", value: "IN" });
    advance(1001);
    expect((await lookup.get(site.publicKey))!.exclusions.excludesSender({ ip: "", country: "IN" })).toBe(true);
  });
});
