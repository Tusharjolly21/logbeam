import { readFileSync } from "node:fs";
import { Pool } from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { PostgresFunnelStore } from "./postgres-store";
import type { FunnelStep } from "./types";

// Runs against a real Postgres when TEST_DATABASE_URL is set (CI does); skipped otherwise.
// Uses its own schema, because other packages' Postgres tests run in parallel against the same database.
const url = process.env.TEST_DATABASE_URL;
const sql = (f: string) => readFileSync(new URL(`../../../../db/postgres/${f}`, import.meta.url), "utf8");

const steps: FunnelStep[] = [
  { kind: "page", match: "/pricing", name: "Pricing" },
  { kind: "event", match: "signup", name: "Signed up" },
];

describe.skipIf(!url)("postgres funnel store", () => {
  let pool: Pool;
  let store: PostgresFunnelStore;

  beforeAll(async () => {
    const admin = new Pool({ connectionString: url, max: 1 });
    await admin.query("DROP SCHEMA IF EXISTS funnels_test CASCADE; CREATE SCHEMA funnels_test");
    await admin.end();
    pool = new Pool({ connectionString: url, options: "-c search_path=funnels_test" });
    for (const f of ["001_auth.sql", "002_sites.sql", "006_funnels.sql", "026_funnel_window.sql"]) await pool.query(sql(f));
    store = new PostgresFunnelStore(pool);
  });
  beforeEach(async () => {
    await pool.query("TRUNCATE sites, workspaces CASCADE");
    await pool.query("INSERT INTO workspaces (id, name) VALUES ('w1', 'one')");
    await pool.query("INSERT INTO sites (id, workspace_id, domain, name, public_key, allowed_origins) VALUES ('s1', 'w1', 's1.com', 's1', 'ks1', ARRAY['https://x.com'])");
  });
  afterAll(async () => {
    await pool?.end();
  });

  it("stores a completion window and defaults it to the same day", async () => {
    expect(await store.create("s1", { name: "Day", steps })).toMatchObject({ ok: true, funnel: { windowDays: 1 } });
    expect(await store.create("s1", { name: "Week", steps, windowDays: 7 })).toMatchObject({ ok: true, funnel: { windowDays: 7, steps } });
    expect((await store.list("s1")).map((f) => [f.name, f.windowDays])).toEqual([
      ["Day", 1],
      ["Week", 7],
    ]);
  });

  it("keeps funnels saved before the window existed on the same-day rule", async () => {
    await pool.query("INSERT INTO funnels (id, site_id, name, steps) VALUES ('old', 's1', 'Old', $1::jsonb)", [JSON.stringify(steps)]);
    expect((await store.list("s1"))[0]).toMatchObject({ id: "old", windowDays: 1 });
  });

  it("refuses a window the database does not allow", async () => {
    await expect(store.create("s1", { name: "Too long", steps, windowDays: 31 })).rejects.toThrow(/window_days/);
  });
});
