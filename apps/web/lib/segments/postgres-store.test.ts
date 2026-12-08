import { readFileSync } from "node:fs";
import { Pool } from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { Filter } from "../stats/filters";
import { PostgresSegmentStore } from "./postgres-store";
import { MAX_SEGMENTS_PER_SITE } from "./types";

// Runs against a real Postgres when TEST_DATABASE_URL is set (CI does); skipped otherwise.
// Uses its own schema, because other packages' Postgres tests run in parallel against the same database.
const url = process.env.TEST_DATABASE_URL;
const sql = (f: string) => readFileSync(new URL(`../../../../db/postgres/${f}`, import.meta.url), "utf8");
const blog: Filter[] = [
  { dimension: "page", op: "contains", value: "/blog" },
  { dimension: "country", op: "is_not", value: "IN" },
];

describe.skipIf(!url)("postgres segment store", () => {
  let pool: Pool;
  let store: PostgresSegmentStore;

  beforeAll(async () => {
    const admin = new Pool({ connectionString: url, max: 1 });
    await admin.query("DROP SCHEMA IF EXISTS segments_test CASCADE; CREATE SCHEMA segments_test");
    await admin.end();
    pool = new Pool({ connectionString: url, options: "-c search_path=segments_test" });
    for (const f of ["001_auth.sql", "002_sites.sql", "028_segments.sql"]) await pool.query(sql(f));
    store = new PostgresSegmentStore(pool);
  });
  beforeEach(async () => {
    await pool.query("TRUNCATE sites, workspaces CASCADE");
    await pool.query("INSERT INTO workspaces (id, name) VALUES ('w1', 'one')");
    for (const id of ["s1", "s2"])
      await pool.query("INSERT INTO sites (id, workspace_id, domain, name, public_key, allowed_origins) VALUES ($1, 'w1', $1 || '.com', $1, 'k' || $1, ARRAY['https://x.com'])", [id]);
  });
  afterAll(async () => {
    await pool?.end();
  });

  it("round-trips a segment's filters and lists by name, ignoring case", async () => {
    const r = await store.add("s1", { name: "zebra", filters: blog });
    if (!r.ok) throw new Error("add");
    expect(r.segment).toMatchObject({ siteId: "s1", name: "zebra", filters: blog });
    await store.add("s1", { name: "Apple", filters: [{ dimension: "source", op: "is", value: "" }] });
    const list = await store.list("s1");
    expect(list.map((s) => s.name)).toEqual(["Apple", "zebra"]);
    expect(list[0]!.filters).toEqual([{ dimension: "source", op: "is", value: "" }]);
    expect(await store.list("s2")).toEqual([]);
  });

  it("tells a taken name from a full site", async () => {
    await store.add("s1", { name: "Blog", filters: blog });
    expect(await store.add("s1", { name: "blog", filters: blog })).toEqual({ ok: false, error: "name_taken" });
    for (let i = 1; i < MAX_SEGMENTS_PER_SITE; i++) await store.add("s1", { name: `s${i}`, filters: blog });
    expect(await store.add("s1", { name: "one more", filters: blog })).toEqual({ ok: false, error: "limit" });
  });

  it("deletes only within the site, and with the site", async () => {
    const r = await store.add("s1", { name: "Blog", filters: blog });
    if (!r.ok) throw new Error("add");
    expect(await store.delete("s2", r.segment.id)).toBe(false);
    await store.add("s1", { name: "Other", filters: blog });
    expect(await store.delete("s1", r.segment.id)).toBe(true);
    await pool.query("DELETE FROM sites WHERE id = 's1'");
    expect(await store.list("s1")).toEqual([]);
  });

  it("leaves out a segment whose stored filters no longer read as filters", async () => {
    await pool.query("INSERT INTO segments (id, site_id, name, filters) VALUES ('old', 's1', 'Old', 'f_colour=red')");
    expect(await store.list("s1")).toEqual([]);
  });
});
