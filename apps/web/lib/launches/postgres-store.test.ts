import { readFileSync } from "node:fs";
import { Pool } from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { PostgresLaunchStore } from "./postgres-store";
import { MAX_LAUNCHES_PER_SITE, type NewLaunch } from "./types";

// Runs against a real Postgres when TEST_DATABASE_URL is set (CI does); skipped otherwise.
// Uses its own schema, because other packages' Postgres tests run in parallel against the same database.
const url = process.env.TEST_DATABASE_URL;
const sql = (f: string) => readFileSync(new URL(`../../../../db/postgres/${f}`, import.meta.url), "utf8");
const H = 3_600_000;
const T0 = new Date("2026-12-08T08:00:00Z");
const input = (over: Partial<NewLaunch> = {}): NewLaunch => ({ name: "Show HN", platform: "hackernews", postUrl: "https://news.ycombinator.com/item?id=1", startsAt: T0, endsAt: new Date(T0.getTime() + 24 * H), goalId: null, ...over });

describe.skipIf(!url)("postgres launch store", () => {
  let pool: Pool;
  let store: PostgresLaunchStore;

  beforeAll(async () => {
    const admin = new Pool({ connectionString: url, max: 1 });
    await admin.query("DROP SCHEMA IF EXISTS launches_test CASCADE; CREATE SCHEMA launches_test");
    await admin.end();
    pool = new Pool({ connectionString: url, options: "-c search_path=launches_test" });
    for (const f of ["001_auth.sql", "002_sites.sql", "004_goals.sql", "032_launches.sql"]) await pool.query(sql(f));
    store = new PostgresLaunchStore(pool);
  });
  beforeEach(async () => {
    await pool.query("TRUNCATE sites, workspaces CASCADE");
    await pool.query("INSERT INTO workspaces (id, name) VALUES ('w1', 'one')");
    for (const id of ["s1", "s2"])
      await pool.query("INSERT INTO sites (id, workspace_id, domain, name, public_key, allowed_origins) VALUES ($1, 'w1', $1 || '.com', $1, 'k' || $1, ARRAY['https://x.com'])", [id]);
    await pool.query("INSERT INTO goals (id, site_id, kind, match, name) VALUES ('g1', 's1', 'event', 'signup', 'Sign up'), ('g2', 's2', 'event', 'signup', 'Sign up')");
  });
  afterAll(async () => {
    await pool?.end();
  });

  it("round-trips a launch and lists newest first per site", async () => {
    const a = await store.add("s1", input({ goalId: "g1" }));
    expect(a).toMatchObject({ siteId: "s1", name: "Show HN", platform: "hackernews", postUrl: "https://news.ycombinator.com/item?id=1", startsAt: T0, goalId: "g1", shareToken: null });
    const b = await store.add("s1", input({ name: "Later", startsAt: new Date(T0.getTime() + H), endsAt: new Date(T0.getTime() + 2 * H) }));
    await store.add("s2", input());
    expect((await store.list("s1")).map((l) => l.id)).toEqual([b!.id, a!.id]);
    expect(await store.get("s2", a!.id)).toBeNull();
    expect(await store.get("s1", a!.id)).toEqual(a);
  });

  it("never links another site's goal, and forgets a deleted goal", async () => {
    expect((await store.add("s1", input({ goalId: "g2" })))?.goalId).toBeNull();
    const l = await store.add("s1", input({ goalId: "g1" }));
    await pool.query("DELETE FROM goals WHERE id = 'g1'");
    expect((await store.get("s1", l!.id))?.goalId).toBeNull();
  });

  it("stops at the limit", async () => {
    for (let i = 0; i < MAX_LAUNCHES_PER_SITE; i++) expect(await store.add("s1", input())).not.toBeNull();
    expect(await store.add("s1", input())).toBeNull();
    expect(await store.add("s2", input())).not.toBeNull();
  });

  it("ends early only inside the window", async () => {
    const l = await store.add("s1", input());
    expect((await store.end("s1", l!.id, new Date(T0.getTime() + 99 * H)))?.endsAt).toEqual(l!.endsAt);
    expect((await store.end("s1", l!.id, new Date(T0.getTime() - H)))?.endsAt).toEqual(l!.endsAt);
    expect((await store.end("s1", l!.id, new Date(T0.getTime() + 3 * H)))?.endsAt).toEqual(new Date(T0.getTime() + 3 * H));
    expect(await store.end("s2", l!.id, new Date(T0.getTime() + H))).toBeNull();
  });

  it("shares by token, within the site, and unshares", async () => {
    const l = await store.add("s1", input());
    expect(await store.setShareToken("s2", l!.id, "tok")).toBeNull();
    expect((await store.setShareToken("s1", l!.id, "tok"))?.shareToken).toBe("tok");
    expect((await store.byToken("tok"))?.id).toBe(l!.id);
    await store.setShareToken("s1", l!.id, null);
    expect(await store.byToken("tok")).toBeNull();
  });

  it("refuses windows the table does not allow", async () => {
    await expect(store.add("s1", input({ endsAt: T0 }))).rejects.toThrow();
    await expect(store.add("s1", input({ endsAt: new Date(T0.getTime() + 15 * 24 * H) }))).rejects.toThrow();
    await expect(store.add("s1", input({ platform: "myspace" as never }))).rejects.toThrow();
  });

  it("deletes within the site, and with the site", async () => {
    const l = await store.add("s1", input());
    expect(await store.remove("s2", l!.id)).toBe(false);
    expect(await store.remove("s1", l!.id)).toBe(true);
    await store.add("s1", input());
    await pool.query("DELETE FROM sites WHERE id = 's1'");
    expect(await store.list("s1")).toEqual([]);
  });
});
