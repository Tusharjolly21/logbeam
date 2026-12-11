import { readFileSync } from "node:fs";
import { Pool } from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { PostgresWaitlistStore } from "./postgres-store";

// Runs against a real Postgres when TEST_DATABASE_URL is set (CI does); skipped otherwise.
// Uses its own schema, because other packages' Postgres tests run in parallel against the same database.
const url = process.env.TEST_DATABASE_URL;
const sql = (f: string) => readFileSync(new URL(`../../../../db/postgres/${f}`, import.meta.url), "utf8");
const T0 = new Date("2026-12-11T10:00:00Z");
const entry = (email: string, hash = `h-${email}`) => ({ email, source: "/pricing", leaveTokenHash: hash, createdAt: T0 });

describe.skipIf(!url)("postgres waitlist store", () => {
  let pool: Pool;
  let store: PostgresWaitlistStore;

  beforeAll(async () => {
    const admin = new Pool({ connectionString: url, max: 1 });
    await admin.query("DROP SCHEMA IF EXISTS waitlist_test CASCADE; CREATE SCHEMA waitlist_test");
    await admin.end();
    pool = new Pool({ connectionString: url, options: "-c search_path=waitlist_test" });
    await pool.query(sql("036_waitlist.sql"));
    await pool.query(sql("036_waitlist.sql")); // runs twice without error
    store = new PostgresWaitlistStore(pool);
  });
  beforeEach(async () => {
    await pool.query("TRUNCATE waitlist_entries");
  });
  afterAll(async () => {
    await pool?.end();
  });

  it("adds an address once and keeps the first entry", async () => {
    expect(await store.add(entry("ada@example.com", "h1"))).toBe(true);
    expect(await store.add({ ...entry("ada@example.com", "h2"), source: "/" })).toBe(false);
    const { rows } = await pool.query("SELECT email, source, leave_token_hash, created_at FROM waitlist_entries");
    expect(rows).toEqual([{ email: "ada@example.com", source: "/pricing", leave_token_hash: "h1", created_at: T0 }]);
    expect(await store.count()).toBe(1);
  });

  it("removes by leave token only", async () => {
    await store.add(entry("a@x.com", "ha"));
    await store.add(entry("b@x.com", "hb"));
    expect(await store.removeByLeaveToken("nope")).toBe(false);
    expect(await store.removeByLeaveToken("ha")).toBe(true);
    expect(await store.count()).toBe(1);
  });

  it("refuses mixed-case or oversized addresses at the database too", async () => {
    await expect(store.add(entry("Ada@x.com"))).rejects.toThrow();
    await expect(store.add({ ...entry("a@x.com"), source: "/".repeat(201) })).rejects.toThrow();
  });
});
