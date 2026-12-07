import { readFileSync } from "node:fs";
import { Pool } from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { PostgresReportStore } from "./postgres-store";

// Runs against a real Postgres when TEST_DATABASE_URL is set (CI does); skipped otherwise.
// Uses its own schema, because other packages' Postgres tests run in parallel against the same database.
const url = process.env.TEST_DATABASE_URL;
const sql = (f: string) => readFileSync(new URL(`../../../../db/postgres/${f}`, import.meta.url), "utf8");
const monday = new Date("2026-11-30T00:00:00Z");

describe.skipIf(!url)("postgres report store", () => {
  let pool: Pool;
  let store: PostgresReportStore;

  beforeAll(async () => {
    const admin = new Pool({ connectionString: url, max: 1 });
    await admin.query("DROP SCHEMA IF EXISTS reports_test CASCADE; CREATE SCHEMA reports_test");
    await admin.end();
    pool = new Pool({ connectionString: url, options: "-c search_path=reports_test" });
    for (const f of ["001_auth.sql", "002_sites.sql", "009_site_timezone.sql", "019_teams.sql", "021_email_reports.sql"]) await pool.query(sql(f));
    store = new PostgresReportStore(pool);
  });
  beforeEach(async () => {
    await pool.query("TRUNCATE users, workspaces CASCADE");
    await pool.query("INSERT INTO users (id, email, password_hash) VALUES ('u1', 'ana@acme.com', 'x'), ('u2', 'bo@acme.com', 'x')");
    await pool.query("INSERT INTO workspaces (id, name) VALUES ('w1', 'Acme'), ('w2', 'Other')");
    await pool.query("INSERT INTO memberships (workspace_id, user_id, role) VALUES ('w1', 'u1', 'owner'), ('w1', 'u2', 'viewer')");
    await pool.query(
      `INSERT INTO sites (id, workspace_id, domain, name, public_key, allowed_origins, timezone) VALUES
       ('s1', 'w1', 'acme.com', 'Acme', 'k1', ARRAY['https://acme.com'], 'Asia/Kolkata'),
       ('s2', 'w2', 'other.com', 'Other', 'k2', ARRAY['https://other.com'], 'UTC')`,
    );
  });
  afterAll(async () => {
    await pool?.end();
  });

  it("turns reports on and off, keeping the token of one that is already on", async () => {
    await store.set("u1", "s1", "weekly", true);
    const [first] = await store.listForUser("u1");
    expect(first).toMatchObject({ userId: "u1", siteId: "s1", frequency: "weekly" });
    expect(first!.unsubscribeToken).toMatch(/^[A-Za-z0-9_-]{43}$/);
    await store.set("u1", "s1", "weekly", true);
    expect((await store.listForUser("u1"))[0]!.unsubscribeToken).toBe(first!.unsubscribeToken);
    await store.set("u1", "s1", "weekly", false);
    expect(await store.listForUser("u1")).toEqual([]);
  });

  it("lists recipients with their email and the site's time zone, only while they are members", async () => {
    await store.set("u1", "s1", "weekly", true);
    await store.set("u2", "s1", "weekly", true);
    await store.set("u1", "s2", "weekly", true); // not a member of w2
    await store.set("u1", "s1", "monthly", true);
    const weekly = await store.recipients("weekly");
    expect(weekly.map((r) => [r.userId, r.email, r.site.id, r.site.timezone])).toEqual([
      ["u1", "ana@acme.com", "s1", "Asia/Kolkata"],
      ["u2", "bo@acme.com", "s1", "Asia/Kolkata"],
    ]);
    await pool.query("DELETE FROM memberships WHERE user_id = 'u2'");
    expect((await store.recipients("weekly")).map((r) => r.userId)).toEqual(["u1"]);
    expect((await store.recipients("monthly")).map((r) => r.site.name)).toEqual(["Acme"]);
  });

  it("stops one report by token, or all of a person's", async () => {
    await store.set("u1", "s1", "weekly", true);
    await store.set("u1", "s1", "monthly", true);
    const weekly = (await store.listForUser("u1")).find((s) => s.frequency === "weekly")!;
    expect(await store.findByToken(weekly.unsubscribeToken)).toMatchObject({ frequency: "weekly" });
    expect(await store.removeByToken(weekly.unsubscribeToken)).toMatchObject({ siteId: "s1", frequency: "weekly" });
    expect(await store.removeByToken(weekly.unsubscribeToken)).toBeNull();
    expect(await store.removeAllForUser("u1")).toBe(1);
  });

  it("claims a period once, releases it, and prunes old claims", async () => {
    expect(await store.claim("u1", "s1", "weekly", monday)).toBe(true);
    expect(await store.claim("u1", "s1", "weekly", monday)).toBe(false);
    expect(await store.claim("u1", "s1", "monthly", monday)).toBe(true);
    await store.release("u1", "s1", "weekly", monday);
    expect(await store.claim("u1", "s1", "weekly", monday)).toBe(true);
    await store.prune(new Date("2026-12-01T00:00:00Z"));
    expect(await store.claim("u1", "s1", "weekly", monday)).toBe(true);
  });

  it("goes when the site or the person does", async () => {
    await store.set("u1", "s1", "weekly", true);
    await store.claim("u1", "s1", "weekly", monday);
    await pool.query("DELETE FROM sites WHERE id = 's1'");
    expect(await store.listForUser("u1")).toEqual([]);
    expect((await pool.query("SELECT 1 FROM email_report_sends")).rows).toHaveLength(0);
  });
});
