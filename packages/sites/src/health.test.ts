import { readFileSync } from "node:fs";
import { Pool } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  cleanOrigin,
  createMemorySiteSignalStore,
  createPostgresSiteSignalStore,
  createKvMarks,
  createSignalRecorder,
  isRefusalSignal,
  STREAK_GAP_MS,
  type SiteSignalStore,
} from "./health";

const t0 = new Date("2026-12-09T12:00:00Z");
const at = (ms: number) => new Date(t0.getTime() + ms);
const MIN = 60_000;

describe("cleanOrigin", () => {
  it("keeps a plain http(s) origin", () => {
    expect(cleanOrigin("https://www.example.com")).toBe("https://www.example.com");
    expect(cleanOrigin("http://localhost:3000")).toBe("http://localhost:3000");
  });
  it("drops anything else the header could carry", () => {
    expect(cleanOrigin(null)).toBe("");
    expect(cleanOrigin("null")).toBe("");
    expect(cleanOrigin("https://example.com/path")).toBe("");
    expect(cleanOrigin("javascript:alert(1)")).toBe("");
    expect(cleanOrigin("chrome-extension://abc")).toBe("");
    expect(cleanOrigin("https://<b>.com")).toBe("");
    expect(cleanOrigin(`https://${"a".repeat(300)}.com`)).toBe("");
  });
});

describe("isRefusalSignal", () => {
  it("tells refusals from the visitor id signals", () => {
    expect(isRefusalSignal("origin_not_allowed")).toBe(true);
    expect(isRefusalSignal("ids_missing")).toBe(false);
    expect(isRefusalSignal("plan_limit_reached")).toBe(false);
  });
});

function storeTests(name: string, make: () => Promise<SiteSignalStore>) {
  describe(name, () => {
    it("records a first sighting and counts the next ones", async () => {
      const store = await make();
      await store.record("s1", "origin_not_allowed", "https://www.one.com", t0);
      await store.record("s1", "origin_not_allowed", "", at(5 * MIN));
      const [r] = await store.list("s1");
      expect(r).toEqual({ siteId: "s1", signal: "origin_not_allowed", detail: "https://www.one.com", firstSeenAt: t0, lastSeenAt: at(5 * MIN), seen: 2 });
    });

    it("keeps the newest detail and never moves last seen back", async () => {
      const store = await make();
      await store.record("s1", "origin_not_allowed", "https://a.one.com", at(10 * MIN));
      await store.record("s1", "origin_not_allowed", "https://b.one.com", at(5 * MIN));
      const [r] = await store.list("s1");
      expect(r!.detail).toBe("https://b.one.com");
      expect(r!.lastSeenAt).toEqual(at(10 * MIN));
    });

    it("starts a new streak after a day without the signal", async () => {
      const store = await make();
      await store.record("s1", "invalid_batch", "", t0);
      await store.record("s1", "invalid_batch", "", at(STREAK_GAP_MS - MIN));
      expect((await store.list("s1"))[0]!.firstSeenAt).toEqual(t0);
      const later = at(2 * STREAK_GAP_MS + MIN);
      await store.record("s1", "invalid_batch", "", later);
      expect((await store.list("s1"))[0]!.firstSeenAt).toEqual(later);
    });

    it("lists one site newest first, and every site's recent signals", async () => {
      const store = await make();
      await store.record("s1", "ids_missing", "", t0);
      await store.record("s1", "ids_present", "", at(MIN));
      await store.record("s2", "invalid_json", "", at(-2 * 3_600_000));
      expect((await store.list("s1")).map((r) => r.signal)).toEqual(["ids_present", "ids_missing"]);
      expect((await store.listSince(at(-3_600_000))).map((r) => `${r.siteId}:${r.signal}`).sort()).toEqual(["s1:ids_missing", "s1:ids_present"]);
    });

    it("caps the detail", async () => {
      const store = await make();
      await store.record("s1", "origin_not_allowed", "x".repeat(500), t0);
      expect((await store.list("s1"))[0]!.detail).toHaveLength(200);
    });
  });
}

storeTests("memory signal store", async () => createMemorySiteSignalStore());

describe("createSignalRecorder", () => {
  it("writes each site and signal at most once per interval", async () => {
    const store = createMemorySiteSignalStore();
    let now = t0;
    const note = createSignalRecorder(store, { intervalMs: 5 * MIN, now: () => now });
    await note("s1", "ids_missing");
    await note("s1", "ids_missing");
    await note("s1", "ids_present");
    await note("s2", "ids_missing");
    now = at(4 * MIN);
    await note("s1", "ids_missing");
    expect(store.all().map((r) => `${r.siteId}:${r.signal}:${r.seen}`).sort()).toEqual(["s1:ids_missing:1", "s1:ids_present:1", "s2:ids_missing:1"]);
    now = at(5 * MIN);
    await note("s1", "ids_missing");
    expect((await store.list("s1")).find((r) => r.signal === "ids_missing")!.seen).toBe(2);
  });

  it("never throws, and tries a failed write again only after the interval", async () => {
    const errors: unknown[] = [];
    let fail = true;
    let now = t0;
    const writes: string[] = [];
    const note = createSignalRecorder(
      {
        record: async (siteId, signal) => {
          if (fail) throw new Error("db down");
          writes.push(`${siteId}:${signal}`);
        },
      },
      { intervalMs: 5 * MIN, now: () => now, onError: (e) => errors.push(e) },
    );
    await expect(note("s1", "invalid_json")).resolves.toBeUndefined();
    await note("s1", "invalid_json");
    expect(errors).toHaveLength(1);
    fail = false;
    now = at(5 * MIN);
    await note("s1", "invalid_json");
    expect(writes).toEqual(["s1:invalid_json"]);
  });

  it("forgets old keys instead of growing without bound", async () => {
    const store = createMemorySiteSignalStore();
    const note = createSignalRecorder(store, { now: () => t0, maxKeys: 2 });
    await note("s1", "ids_missing");
    await note("s2", "ids_missing");
    await note("s3", "ids_missing");
    await note("s1", "ids_missing");
    expect((await store.list("s1"))[0]!.seen).toBe(2);
  });
});

// Runs against a real Postgres when TEST_DATABASE_URL is set (CI does); skipped otherwise.
const url = process.env.TEST_DATABASE_URL;
describe.skipIf(!url)("postgres signal store", () => {
  let pool: Pool;
  const sql = (f: string) => readFileSync(new URL(`../../../db/postgres/${f}`, import.meta.url), "utf8");
  beforeAll(async () => {
    const setup = new Pool({ connectionString: url });
    await setup.query("DROP SCHEMA IF EXISTS site_health_test CASCADE; CREATE SCHEMA site_health_test");
    await setup.end();
    pool = new Pool({ connectionString: url, options: "-c search_path=site_health_test" });
    for (const f of ["001_auth.sql", "002_sites.sql", "034_site_health.sql"]) await pool.query(sql(f));
  });
  afterAll(async () => {
    await pool?.end();
  });

  const reset = async () => {
    await pool.query("TRUNCATE sites, workspaces CASCADE");
    await pool.query("INSERT INTO workspaces (id, name) VALUES ('w1', 'one')");
    await pool.query("INSERT INTO sites (id, workspace_id, domain, name, public_key, allowed_origins) VALUES ('s1', 'w1', 'one.com', 'one', 'k1', '{}'), ('s2', 'w1', 'two.com', 'two', 'k2', '{}')");
  };

  storeTests("on postgres", async () => {
    await reset();
    return createPostgresSiteSignalStore(pool);
  });

  it("drops a site's signals with the site", async () => {
    await reset();
    const store = createPostgresSiteSignalStore(pool);
    await store.record("s1", "invalid_json", "", t0);
    await pool.query("DELETE FROM sites WHERE id = 's1'");
    expect(await store.list("s1")).toEqual([]);
  });

  it("refuses a signal the code does not know", async () => {
    await reset();
    await expect(createPostgresSiteSignalStore(pool).record("s1", "plan_limit_reached" as never, "", t0)).rejects.toThrow();
  });
});

describe("createSignalRecorder with marks shared between collector instances", () => {
  const HOUR = 60 * MIN;
  function setup() {
    let now = t0;
    const kept = new Map<string, number>();
    const marks = createKvMarks({
      get: async (key) => ((kept.get(key) ?? 0) > now.getTime() ? "1" : null),
      put: async (key, _value, options) => void kept.set(key, now.getTime() + options!.expirationTtl! * 1000),
    });
    const writes: string[] = [];
    const store = { record: async (siteId: string, signal: string) => void writes.push(`${siteId}:${signal}`) };
    const instance = () => createSignalRecorder(store, { shared: marks, now: () => now });
    return { writes, instance, at: (ms: number) => (now = at(ms)) };
  }

  it("writes an unchanged ids answer twice a day, not once per instance", async () => {
    const { writes, instance, at } = setup();
    for (let i = 0; i < 5; i++) await instance()("s1", "ids_present");
    at(11 * HOUR);
    await instance()("s1", "ids_present");
    expect(writes).toEqual(["s1:ids_present"]);
    at(12 * HOUR);
    await instance()("s1", "ids_present");
    expect(writes).toHaveLength(2);
  });

  it("repeats a refusal within the hour it counts as current for", async () => {
    const { writes, instance, at } = setup();
    await instance()("s1", "origin_not_allowed");
    await instance()("s1", "origin_not_allowed");
    at(30 * MIN);
    await instance()("s1", "origin_not_allowed");
    expect(writes).toHaveLength(2);
  });

  it("notices a fixed tag within half an hour, and does not write on every visit of a mixed site", async () => {
    const { writes, instance, at } = setup();
    await instance()("s1", "ids_present");
    await instance()("s1", "ids_missing");
    for (let i = 0; i < 5; i++) {
      await instance()("s1", "ids_present");
      await instance()("s1", "ids_missing");
    }
    expect(writes).toEqual(["s1:ids_present", "s1:ids_missing"]);
    at(30 * MIN);
    await instance()("s1", "ids_present");
    expect(writes.at(-1)).toBe("s1:ids_present");
  });

  it("falls back to each instance's own interval when the marks fail", async () => {
    const writes: string[] = [];
    const down = async () => Promise.reject(new Error("kv down"));
    const note = createSignalRecorder({ record: async (s, x) => void writes.push(`${s}:${x}`) }, { shared: { has: down, set: down } });
    await note("s1", "ids_present");
    await note("s1", "ids_present");
    expect(writes).toEqual(["s1:ids_present"]);
  });
});
