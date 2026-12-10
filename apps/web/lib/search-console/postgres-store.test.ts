import { readFileSync } from "node:fs";
import { Pool } from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createPostgresSearchConsoleStore } from "./stores";

// Runs against a real Postgres when TEST_DATABASE_URL is set (CI does); skipped otherwise.
// Uses its own schema, because other packages' Postgres tests run in parallel against the same database.
const url = process.env.TEST_DATABASE_URL;
const sql = (f: string) => readFileSync(new URL(`../../../../db/postgres/${f}`, import.meta.url), "utf8");
const T0 = new Date("2026-12-10T12:00:00Z");

describe.skipIf(!url)("postgres Search Console store", () => {
  let pool: Pool;
  let store: ReturnType<typeof createPostgresSearchConsoleStore>;

  beforeAll(async () => {
    const admin = new Pool({ connectionString: url, max: 1 });
    await admin.query("DROP SCHEMA IF EXISTS search_console_test CASCADE; CREATE SCHEMA search_console_test");
    await admin.end();
    pool = new Pool({ connectionString: url, options: "-c search_path=search_console_test" });
    for (const f of ["001_auth.sql", "002_sites.sql", "035_search_console.sql"]) await pool.query(sql(f));
    store = createPostgresSearchConsoleStore(pool);
  });
  beforeEach(async () => {
    await pool.query("TRUNCATE sites, workspaces, users CASCADE");
    await pool.query("INSERT INTO workspaces (id, name) VALUES ('w1', 'one')");
    await pool.query("INSERT INTO users (id, email, password_hash) VALUES ('u1', 'a@b.c', 'x')");
    await pool.query("INSERT INTO sites (id, workspace_id, domain, name, public_key, allowed_origins) VALUES ('s1', 'w1', 'x.com', 'x', 'k1', ARRAY['https://x.com'])");
  });
  afterAll(async () => {
    await pool?.end();
  });

  it("saves, picks a property, breaks and reconnects", async () => {
    const saved = await store.save("s1", { googleEmail: "me@x.com", refreshSealed: "v1.a.b", property: null, connectedBy: "u1" });
    expect(saved).toMatchObject({ siteId: "s1", googleEmail: "me@x.com", property: null, connectedBy: "u1", brokenAt: null });
    expect(await store.setProperty("s1", "sc-domain:x.com")).toBe(true);
    expect(await store.setProperty("nope", "sc-domain:x.com")).toBe(false);
    await store.markBroken("s1", "revoked", T0);
    await store.markBroken("s1", "still revoked", new Date(T0.getTime() + 1000));
    expect(await store.get("s1")).toMatchObject({ property: "sc-domain:x.com", brokenAt: T0, brokenReason: "still revoked" });
    const again = await store.save("s1", { googleEmail: "other@x.com", refreshSealed: "v1.c.d", property: "https://x.com/", connectedBy: null });
    expect(again).toMatchObject({ googleEmail: "other@x.com", refreshSealed: "v1.c.d", property: "https://x.com/", brokenAt: null, brokenReason: null, connectedBy: null });
  });

  it("goes with its site, and a removed user leaves the connection in place", async () => {
    await store.save("s1", { googleEmail: "", refreshSealed: "v1.a.b", property: null, connectedBy: "u1" });
    await pool.query("DELETE FROM users WHERE id = 'u1'");
    expect((await store.get("s1"))?.connectedBy).toBeNull();
    await pool.query("DELETE FROM sites WHERE id = 's1'");
    expect(await store.get("s1")).toBeNull();
    expect(await store.remove("s1")).toBe(false);
  });
});
