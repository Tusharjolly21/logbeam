import { describe, expect, it, vi } from "vitest";
import {
  createKvSharedSettings,
  createMemoryExclusionStore,
  createMemorySiteStore,
  createSettingsPublisher,
  createSiteLookup,
  createSiteService,
  publishExclusionChanges,
  publishSiteChanges,
  SHARED_SETTINGS_TTL_MS,
  type KvNamespace,
} from "./index";

const HOUR = 3_600_000;

function memoryKv() {
  const data = new Map<string, string>();
  const kv = {
    get: vi.fn(async (key: string) => data.get(key) ?? null),
    put: vi.fn(async (key: string, value: string) => void data.set(key, value)),
  } satisfies KvNamespace;
  return { kv, data };
}

async function setup() {
  let t = 1_000_000;
  const now = () => t;
  const { kv, data } = memoryKv();
  const shared = createKvSharedSettings(kv);
  const rawSites = createMemorySiteStore();
  const rawRules = createMemoryExclusionStore();
  const errors: unknown[] = [];
  const publisher = createSettingsPublisher({ sites: rawSites, exclusions: rawRules, shared, now, onError: (e) => errors.push(e) });
  const sites = publishSiteChanges(rawSites, () => publisher);
  const rules = publishExclusionChanges(rawRules, () => publisher);
  const service = createSiteService(sites);
  const made = await service.create("w1", { domain: "example.com" }, { maxSites: 5 });
  if (!made.ok) throw new Error("setup");
  const query = vi.spyOn(rawSites, "getByPublicKey");
  /** A collector instance: its own memory, the shared copy, and the database. */
  const collector = () => createSiteLookup(rawSites, { ttlMs: 60_000, exclusions: rawRules, shared, now, onError: (e) => errors.push(e) });
  return { site: made.value, kv, data, service, rules, query, collector, errors, advance: (ms: number) => (t += ms) };
}

describe("the shared copy of site settings", () => {
  it("is filled by the first instance that asks, so later ones never query the database", async () => {
    const { site, query, collector, advance } = await setup();
    const first = await collector().get(site.publicKey);
    expect(query).toHaveBeenCalledTimes(1);
    advance(6 * HOUR);
    const second = await collector().get(site.publicKey);
    expect(query).toHaveBeenCalledTimes(1);
    expect(second).toEqual(first);
    expect(second).toMatchObject({ id: site.id, mode: "private", timezone: "UTC", allowedOrigins: site.allowedOrigins });
  });

  it("keeps a new instance working while the database is down, however old the copy is", async () => {
    const { site, query, collector, advance, rules } = await setup();
    await collector().get(site.publicKey);
    await rules.add(site.id, { kind: "country", value: "IN" });
    query.mockRejectedValue(new Error("quota exceeded"));
    advance(5 * 24 * HOUR);
    const found = await collector().get(site.publicKey);
    expect(found?.id).toBe(site.id);
    expect(found?.exclusions.excludesSender({ ip: "9.9.9.9", country: "IN" })).toBe(true);
  });

  it("carries a change to the collector without a database query", async () => {
    const { site, service, rules, query, collector, advance } = await setup();
    const running = collector();
    await running.get(site.publicKey);
    await service.update("w1", site.id, { name: "Shop", mode: "product", allowedOrigins: "https://shop.example.com", timezone: "Asia/Kolkata" });
    const rule = await rules.add(site.id, { kind: "ip", value: "203.0.113.7/32" });
    query.mockClear();
    advance(60_001);
    const changed = await running.get(site.publicKey);
    expect(changed).toMatchObject({ mode: "product", allowedOrigins: ["https://shop.example.com"], timezone: "Asia/Kolkata" });
    expect(changed?.exclusions.excludesSender({ ip: "203.0.113.7", country: "" })).toBe(true);
    if (rule.ok) await rules.remove(site.id, rule.exclusion.id);
    await service.setTimeZone("w1", site.id, "UTC");
    query.mockClear();
    advance(60_001);
    expect(await running.get(site.publicKey)).toMatchObject({ timezone: "UTC", exclusions: { empty: true } });
    expect(query).not.toHaveBeenCalled();
  });

  it("refuses a deleted site's key without a database query", async () => {
    const { site, service, query, collector } = await setup();
    await collector().get(site.publicKey);
    await service.remove("w1", site.id);
    query.mockClear();
    expect(await collector().get(site.publicKey)).toBeNull();
    expect(query).not.toHaveBeenCalled();
  });

  it("reads the database again once the copy is old", async () => {
    const { site, query, collector, advance } = await setup();
    await collector().get(site.publicKey);
    advance(SHARED_SETTINGS_TTL_MS);
    await collector().get(site.publicKey);
    await collector().get(site.publicKey);
    expect(query).toHaveBeenCalledTimes(2);
  });

  it("does not store keys that never belonged to a site", async () => {
    const { collector, kv } = await setup();
    expect(await collector().get("lb_live_AAAAAAAAAAAAAAAAAAAAAAAA")).toBeNull();
    expect(kv.put).not.toHaveBeenCalled();
  });

  it("writes nothing when an open dashboard only renews its own-visit rule", async () => {
    const { site, rules, kv } = await setup();
    await rules.setAuto(site.id, true);
    await rules.noteAuto([site.id], { kind: "ip", value: "203.0.113.7/32" });
    kv.put.mockClear();
    await rules.noteAuto([site.id], { kind: "ip", value: "203.0.113.7/32" });
    expect(kv.put).not.toHaveBeenCalled();
  });

  it("falls back to the database when the copy fails, and never fails the change being saved", async () => {
    const { site, service, kv, collector, errors } = await setup();
    kv.get.mockRejectedValue(new Error("kv down"));
    kv.put.mockRejectedValue(new Error("kv down"));
    expect((await collector().get(site.publicKey))?.id).toBe(site.id);
    expect(await service.setTimeZone("w1", site.id, "Asia/Kolkata")).toEqual({ ok: true, value: true });
    expect(await service.remove("w1", site.id)).toBe(true);
    expect(errors.length).toBeGreaterThan(0);
  });

  it("still answers with an error when neither the copy nor the database knows", async () => {
    const { site, query, collector } = await setup();
    query.mockRejectedValue(new Error("db down"));
    await expect(collector().get(site.publicKey)).rejects.toThrow("db down");
  });
});
