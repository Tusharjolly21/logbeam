import { readFileSync } from "node:fs";
import { Pool } from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { PostgresImportStore } from "./postgres-store";
import { IMPORT_SOURCES } from "./types";

// Runs against a real Postgres when TEST_DATABASE_URL is set (CI does); skipped otherwise.
// Uses its own schema, because other packages' Postgres tests run in parallel against the same database.
const url = process.env.TEST_DATABASE_URL;
const sql = (f: string) => readFileSync(new URL(`../../../../db/postgres/${f}`, import.meta.url), "utf8");

describe.skipIf(!url)("postgres import store", () => {
  let pool: Pool;
  let store: PostgresImportStore;

  beforeAll(async () => {
    const admin = new Pool({ connectionString: url, max: 1 });
    await admin.query("DROP SCHEMA IF EXISTS imports_test CASCADE; CREATE SCHEMA imports_test");
    await admin.end();
    pool = new Pool({ connectionString: url, options: "-c search_path=imports_test" });
    for (const f of ["001_auth.sql", "002_sites.sql", "024_site_imports.sql", "027_plausible_imports.sql"]) await pool.query(sql(f));
    store = new PostgresImportStore(pool);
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

  const run = (id: string, startedAgo: string) =>
    pool.query(`UPDATE site_imports SET status = 'running', started_at = now() - $2::interval WHERE id = $1`, [id, startedAgo]);

  it("creates an import awaiting its upload, with zero counts", async () => {
    const job = await store.create({ id: "imp_1", siteId: "s1", source: "umami", createdBy: null });
    expect(job).toMatchObject({ id: "imp_1", siteId: "s1", source: "umami", status: "awaiting_upload", rowsImported: 0, error: null });
    expect(job.createdAt).toBeInstanceOf(Date);
    expect(await store.get("s1", "imp_1")).toEqual(job);
    expect(await store.get("s2", "imp_1")).toBeNull();
  });

  it("takes every source the web app offers, and nothing else", async () => {
    for (const [i, source] of IMPORT_SOURCES.entries()) expect((await store.create({ id: `imp_${i}`, siteId: "s1", source, createdBy: null })).source).toBe(source);
    await expect(pool.query("INSERT INTO site_imports (id, site_id, source) VALUES ('imp_x', 's1', 'ga4')")).rejects.toThrow(/site_imports_source_check/);
  });

  it("lists newest first, per site, and reads counters as numbers", async () => {
    await store.create({ id: "imp_a", siteId: "s1", source: "umami", createdBy: null });
    await pool.query("UPDATE site_imports SET created_at = now() - interval '1 day', rows_imported = 9007199254740 WHERE id = 'imp_a'");
    await store.create({ id: "imp_b", siteId: "s1", source: "posthog", createdBy: null });
    await store.create({ id: "imp_c", siteId: "s2", source: "posthog", createdBy: null });
    const list = await store.list("s1", 10);
    expect(list.map((j) => j.id)).toEqual(["imp_b", "imp_a"]);
    expect(list[1]!.rowsImported).toBe(9007199254740);
  });

  it("knows about running imports, ignoring stuck ones", async () => {
    await store.create({ id: "imp_r", siteId: "s1", source: "umami", createdBy: null });
    await run("imp_r", "1 minute");
    expect(await store.hasRunning("s1", new Date(Date.now() - 3600_000))).toBe(true);
    expect(await store.hasRunning("s1", new Date(Date.now() + 1000))).toBe(false);
    expect(await store.hasRunning("s2", new Date(0))).toBe(false);
  });

  it("starts an undo for finished, failed and waiting imports, and for stuck running ones only", async () => {
    for (const id of ["imp_done", "imp_wait", "imp_run"]) await store.create({ id, siteId: "s1", source: "umami", createdBy: null });
    // One running import per site, so the stuck one belongs to the other site.
    await store.create({ id: "imp_stuck", siteId: "s2", source: "umami", createdBy: null });
    await pool.query("UPDATE site_imports SET status = 'done' WHERE id = 'imp_done'");
    await run("imp_run", "1 minute");
    await run("imp_stuck", "7 hours");
    const stuckBefore = new Date(Date.now() - 6 * 3600_000);
    expect((await store.beginUndo("s1", "imp_done", stuckBefore))?.status).toBe("undoing");
    expect((await store.beginUndo("s1", "imp_wait", stuckBefore))?.status).toBe("undoing");
    expect(await store.beginUndo("s1", "imp_run", stuckBefore)).toBeNull();
    expect((await store.beginUndo("s2", "imp_stuck", stuckBefore))?.status).toBe("undoing");
    expect(await store.beginUndo("s2", "imp_done", stuckBefore)).toBeNull();
    await store.finishUndo("s1", "imp_done");
    const done = await store.get("s1", "imp_done");
    expect(done?.status).toBe("undone");
    expect(done?.finishedAt).toBeInstanceOf(Date);
    expect(await store.beginUndo("s1", "imp_done", stuckBefore)).toBeNull();
  });
});
