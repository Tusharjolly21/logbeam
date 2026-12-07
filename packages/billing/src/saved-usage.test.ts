import { readFileSync } from "node:fs";
import { Pool } from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { UsageSource } from "./ports";
import { createPostgresSavedUsageStore, savedUsage, savingUsage, type SavedUsageStore } from "./saved-usage";

const DEC = new Date("2026-12-01T00:00:00Z");
const JAN = new Date("2027-01-01T00:00:00Z");

function memoryStore(): SavedUsageStore & { rows: Map<string, { events: number; at: Date }> } {
  const rows = new Map<string, { events: number; at: Date }>();
  const k = (w: string, p: Date) => `${w}|${p.toISOString()}`;
  return {
    rows,
    async save(w, p, events, at) {
      const cur = rows.get(k(w, p));
      if (!cur || cur.at <= at) rows.set(k(w, p), { events, at });
    },
    async read(w, p) {
      return rows.get(k(w, p))?.events ?? null;
    },
  };
}

describe("savingUsage", () => {
  it("returns the real count and saves it for the month", async () => {
    const store = memoryStore();
    const inner: UsageSource = { countEvents: async () => 1234 };
    const usage = savingUsage(inner, store, { now: () => new Date("2026-12-07T10:00:00Z") });
    expect(await usage.countEvents("w1", DEC, JAN)).toBe(1234);
    expect(await store.read("w1", DEC)).toBe(1234);
  });
  it("still answers when saving fails, and reports it", async () => {
    const errors: string[] = [];
    const store: SavedUsageStore = { save: async () => { throw new Error("db down"); }, read: async () => null };
    const usage = savingUsage({ countEvents: async () => 5 }, store, { onError: (_e, ws) => errors.push(ws) });
    expect(await usage.countEvents("w1", DEC, JAN)).toBe(5);
    expect(errors).toEqual(["w1"]);
  });
  it("does not save when counting fails", async () => {
    const store = memoryStore();
    const usage = savingUsage({ countEvents: async () => { throw new Error("clickhouse down"); } }, store);
    await expect(usage.countEvents("w1", DEC, JAN)).rejects.toThrow(/clickhouse/);
    expect(store.rows.size).toBe(0);
  });
});

describe("savedUsage", () => {
  it("reads the saved count, and 0 for a month with none", async () => {
    const store = memoryStore();
    await store.save("w1", DEC, 900, new Date());
    const usage = savedUsage(store);
    expect(await usage.countEvents("w1", DEC, JAN)).toBe(900);
    expect(await usage.countEvents("w1", JAN, new Date("2027-02-01T00:00:00Z"))).toBe(0);
    expect(await usage.countEvents("w2", DEC, JAN)).toBe(0);
  });
});

// Runs against a real Postgres when TEST_DATABASE_URL is set (CI does); skipped otherwise.
const url = process.env.TEST_DATABASE_URL;
const sql = (f: string) => readFileSync(new URL(`../../../db/postgres/${f}`, import.meta.url), "utf8");
const SCHEMA = "saved_usage_test";

describe.skipIf(!url)("postgres saved usage store", () => {
  let pool: Pool;
  beforeAll(async () => {
    const setup = new Pool({ connectionString: url });
    await setup.query(`DROP SCHEMA IF EXISTS ${SCHEMA} CASCADE`);
    await setup.query(`CREATE SCHEMA ${SCHEMA}`);
    await setup.end();
    pool = new Pool({ connectionString: url, options: `-c search_path=${SCHEMA}` });
    for (const f of ["001_auth.sql", "018_workspace_usage.sql"]) await pool.query(sql(f));
  });
  beforeEach(async () => {
    await pool.query("TRUNCATE workspace_usage, workspaces CASCADE");
    await pool.query("INSERT INTO workspaces (id, name) VALUES ('w1', 'one')");
  });
  afterAll(async () => { await pool?.end(); });

  it("saves per month, keeps the newest count, and survives big numbers", async () => {
    const store = createPostgresSavedUsageStore(pool);
    expect(await store.read("w1", DEC)).toBeNull();
    await store.save("w1", DEC, 100, new Date("2026-12-07T10:00:00Z"));
    await store.save("w1", DEC, 250, new Date("2026-12-07T11:00:00Z"));
    // An older count arriving late is ignored.
    await store.save("w1", DEC, 90, new Date("2026-12-07T09:00:00Z"));
    expect(await store.read("w1", DEC)).toBe(250);
    await store.save("w1", JAN, 5_000_000_000, new Date("2027-01-02T00:00:00Z"));
    expect(await store.read("w1", JAN)).toBe(5_000_000_000);
    expect(await store.read("w1", DEC)).toBe(250);
  });

  it("goes away with the workspace", async () => {
    const store = createPostgresSavedUsageStore(pool);
    await store.save("w1", DEC, 1, new Date());
    await pool.query("DELETE FROM workspaces WHERE id = 'w1'");
    expect(await store.read("w1", DEC)).toBeNull();
  });
});
