import { readFileSync } from "node:fs";
import { Pool } from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { PostgresNoteStore } from "./postgres-store";
import { MAX_NOTES_PER_SITE } from "./types";

// Runs against a real Postgres when TEST_DATABASE_URL is set (CI does); skipped otherwise.
// Uses its own schema, because other packages' Postgres tests run in parallel against the same database.
const url = process.env.TEST_DATABASE_URL;
const sql = (f: string) => readFileSync(new URL(`../../../../db/postgres/${f}`, import.meta.url), "utf8");

describe.skipIf(!url)("postgres note store", () => {
  let pool: Pool;
  let store: PostgresNoteStore;

  beforeAll(async () => {
    const admin = new Pool({ connectionString: url, max: 1 });
    await admin.query("DROP SCHEMA IF EXISTS notes_test CASCADE; CREATE SCHEMA notes_test");
    await admin.end();
    pool = new Pool({ connectionString: url, options: "-c search_path=notes_test" });
    for (const f of ["001_auth.sql", "002_sites.sql", "008_chart_notes.sql"]) await pool.query(sql(f));
    store = new PostgresNoteStore(pool);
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

  it("round-trips a note with its day as plain text, whatever the server time zone", async () => {
    const r = await store.add("s1", { day: "2026-12-05", text: "Launched" });
    if (!r.ok) throw new Error("add");
    expect(r.note).toMatchObject({ siteId: "s1", day: "2026-12-05", text: "Launched" });
    expect(await store.list("s1", "2026-12-05", "2026-12-05")).toHaveLength(1);
  });

  it("lists by day range and site, oldest day first", async () => {
    await store.add("s1", { day: "2026-12-03", text: "b" });
    await store.add("s1", { day: "2026-12-01", text: "a" });
    await store.add("s2", { day: "2026-12-02", text: "other" });
    await store.add("s1", { day: "2026-11-01", text: "early" });
    expect((await store.list("s1", "2026-12-01", "2026-12-31")).map((n) => n.text)).toEqual(["a", "b"]);
  });

  it("deletes only the site's own note and cascades with the site", async () => {
    const r = await store.add("s1", { day: "2026-12-01", text: "a" });
    if (!r.ok) throw new Error("add");
    expect(await store.delete("s2", r.note.id)).toBe(false);
    expect(await store.delete("s1", r.note.id)).toBe(true);
    await store.add("s1", { day: "2026-12-01", text: "again" });
    await pool.query("DELETE FROM sites WHERE id = 's1'");
    expect((await pool.query("SELECT 1 FROM chart_notes")).rows).toHaveLength(0);
  });

  it("refuses a note past the per-site limit", async () => {
    await pool.query("INSERT INTO chart_notes (id, site_id, day, text) SELECT 'n' || g, 's1', '2026-12-01', 'x' FROM generate_series(1, $1) g", [MAX_NOTES_PER_SITE]);
    expect(await store.add("s1", { day: "2026-12-01", text: "one too many" })).toEqual({ ok: false, error: "limit" });
    expect((await store.add("s2", { day: "2026-12-01", text: "fine" })).ok).toBe(true);
  });
});
