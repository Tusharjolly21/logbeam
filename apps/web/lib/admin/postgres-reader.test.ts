import { readdirSync, readFileSync } from "node:fs";
import { Pool } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PostgresAdminReader } from "./postgres-reader";

// Runs against a real Postgres when TEST_DATABASE_URL is set (CI does); skipped otherwise.
// Own schema with every migration, because other Postgres tests run in parallel against the same database.
const url = process.env.TEST_DATABASE_URL;
const dir = new URL("../../../../db/postgres/", import.meta.url);
const NOW = new Date("2026-12-13T09:00:00Z");

describe.skipIf(!url)("postgres admin reader", () => {
  let pool: Pool;
  let reader: PostgresAdminReader;

  beforeAll(async () => {
    const admin = new Pool({ connectionString: url, max: 1 });
    await admin.query(
      "DROP SCHEMA IF EXISTS admin_reader_test CASCADE; CREATE SCHEMA admin_reader_test",
    );
    await admin.end();
    pool = new Pool({
      connectionString: url,
      options: "-c search_path=admin_reader_test",
      max: 1,
    });
    for (const f of readdirSync(dir)
      .filter((f) => f.endsWith(".sql"))
      .sort())
      await pool.query(readFileSync(new URL(f, dir), "utf8"));
    await pool.query(`
      INSERT INTO users (id, email, password_hash, created_at, email_verified_at, name) VALUES
        ('u1', 'ada@example.com', 'x', '2026-12-01T00:00:00Z', '2026-12-01T00:05:00Z', 'Ada'),
        ('u2', 'bob@example.com', 'x', '2026-12-10T00:00:00Z', NULL, NULL),
        ('u3', 'cy@example.com', 'x', '2026-12-12T00:00:00Z', NULL, NULL);
      INSERT INTO workspaces (id, name, created_at) VALUES ('w1', 'Ada HQ', '2026-12-01T00:00:00Z'), ('w2', 'Bob space', '2026-12-10T00:00:00Z');
      INSERT INTO memberships (workspace_id, user_id, role, created_at) VALUES
        ('w1', 'u1', 'owner', '2026-12-01T00:00:00Z'), ('w2', 'u2', 'owner', '2026-12-10T00:00:00Z'), ('w1', 'u2', 'viewer', '2026-12-11T00:00:00Z');
      INSERT INTO sites (id, workspace_id, domain, name, public_key, allowed_origins, created_at) VALUES
        ('s1', 'w1', 'ada.dev', 'Ada', 'k1', '{}', '2026-12-02T00:00:00Z'), ('s2', 'w1', 'blog.ada.dev', 'Blog', 'k2', '{}', '2026-12-03T00:00:00Z');
      INSERT INTO subscriptions (workspace_id, plan_id, billing_interval, status, provider, provider_subscription_id, trial_ends_at, current_period_end, last_event_at)
        VALUES ('w1', '1m', 'month', 'active', 'polar', 'sub_1', '2026-12-20T00:00:00Z', '2026-12-20T00:00:00Z', '2026-12-06T00:00:00Z');
      INSERT INTO workspace_usage (workspace_id, period_start, events, counted_at) VALUES ('w1', '2026-12-01', 1234, now()), ('w1', '2026-11-01', 999, now());
      INSERT INTO sessions (token_hash, user_id, workspace_id, expires_at, created_at) VALUES
        ('t1', 'u1', 'w1', '2027-01-01T00:00:00Z', '2026-12-12T10:00:00Z'), ('t0', 'u1', 'w1', '2027-01-01T00:00:00Z', '2026-12-05T10:00:00Z'),
        ('t2', 'u2', 'w2', '2026-12-12T00:00:00Z', '2026-11-12T00:00:00Z');
      INSERT INTO site_health_incidents (site_id, kind, reason, detail, last_event_at, usual_per_hour, started_at, notified_at, resolved_at, last_notified_at) VALUES
        ('s1', 'refused', 'origin_not_allowed', 'https://shop.ada.dev', '2026-12-12T08:00:00Z', NULL, '2026-12-12T09:00:00Z', '2026-12-12T09:00:00Z', NULL, '2026-12-12T09:00:00Z'),
        ('s2', 'stopped', '', '', '2026-12-01T08:00:00Z', 2.5, '2026-12-01T12:00:00Z', NULL, '2026-12-02T00:00:00Z', NULL);
      INSERT INTO site_signals (site_id, signal, detail, first_seen_at, last_seen_at, seen) VALUES
        ('s1', 'origin_not_allowed', 'https://shop.ada.dev', '2026-12-12T09:00:00Z', '2026-12-12T10:00:00Z', 40),
        ('s2', 'invalid_json', '', '2026-11-01T09:00:00Z', '2026-11-02T10:00:00Z', 2);
      INSERT INTO waitlist_entries (email, source, leave_token_hash, created_at) VALUES
        ('ada@example.com', '/pricing', 'h1', '2026-11-20T00:00:00Z'), ('zed@example.com', '', 'h2', '2026-11-25T00:00:00Z');
    `);
    reader = new PostgresAdminReader(pool);
  });
  afterAll(async () => {
    await pool?.end();
  });

  it("lists every account newest first with its own workspace, sites, plan and this month's usage", async () => {
    const rows = await reader.accounts(NOW);
    expect(rows.map((r) => r.email)).toEqual([
      "cy@example.com",
      "bob@example.com",
      "ada@example.com",
    ]);
    const [cy, bob, ada] = rows;
    expect(ada).toEqual({
      userId: "u1",
      email: "ada@example.com",
      name: "Ada",
      createdAt: new Date("2026-12-01T00:00:00Z"),
      emailVerifiedAt: new Date("2026-12-01T00:05:00Z"),
      lastSignInAt: new Date("2026-12-12T10:00:00Z"),
      workspaceCount: 1,
      workspace: { id: "w1", name: "Ada HQ", role: "owner" },
      siteDomains: ["ada.dev", "blog.ada.dev"],
      siteCount: 2,
      plan: {
        planId: "1m",
        interval: "month",
        status: "active",
        provider: "polar",
        trialEndsAt: new Date("2026-12-20T00:00:00Z"),
        currentPeriodEnd: new Date("2026-12-20T00:00:00Z"),
        cancelAtPeriodEnd: false,
      },
      eventsThisMonth: 1234,
    });
    // Bob owns w2 and is a viewer in w1: his own workspace is the one he owns. His only sign-in has expired.
    expect(bob).toMatchObject({
      workspace: { id: "w2", role: "owner" },
      workspaceCount: 2,
      siteCount: 0,
      siteDomains: [],
      plan: null,
      eventsThisMonth: null,
      lastSignInAt: null,
      emailVerifiedAt: null,
    });
    expect(cy).toMatchObject({
      workspace: null,
      workspaceCount: 0,
      siteCount: 0,
      plan: null,
    });
  });

  it("lists every plan with its workspace and owner, latest change first", async () => {
    expect(await reader.subscriptions()).toEqual([
      {
        workspaceId: "w1",
        workspaceName: "Ada HQ",
        owner: { id: "u1", email: "ada@example.com", name: "Ada" },
        plan: { planId: "1m", interval: "month", status: "active", provider: "polar", trialEndsAt: new Date("2026-12-20T00:00:00Z"), currentPeriodEnd: new Date("2026-12-20T00:00:00Z"), cancelAtPeriodEnd: false },
        lastEventAt: new Date("2026-12-06T00:00:00Z"),
      },
    ]);
  });

  it("lists every site newest first with its workspace and owner", async () => {
    expect(await reader.sites()).toEqual([
      { id: "s2", domain: "blog.ada.dev", name: "Blog", mode: "private", createdAt: new Date("2026-12-03T00:00:00Z"), workspaceId: "w1", workspaceName: "Ada HQ", owner: { id: "u1", email: "ada@example.com" } },
      { id: "s1", domain: "ada.dev", name: "Ada", mode: "private", createdAt: new Date("2026-12-02T00:00:00Z"), workspaceId: "w1", workspaceName: "Ada HQ", owner: { id: "u1", email: "ada@example.com" } },
    ]);
  });

  it("lists open site problems, and fixed ones only since the given time", async () => {
    const open = {
      siteId: "s1", domain: "ada.dev", workspaceName: "Ada HQ", owner: { id: "u1", email: "ada@example.com" }, kind: "refused", reason: "origin_not_allowed",
      detail: "https://shop.ada.dev", lastEventAt: new Date("2026-12-12T08:00:00Z"), usualPerHour: null, startedAt: new Date("2026-12-12T09:00:00Z"),
      notifiedAt: new Date("2026-12-12T09:00:00Z"), resolvedAt: null,
    };
    expect(await reader.incidents(new Date("2026-12-06T00:00:00Z"))).toEqual([open]);
    expect((await reader.incidents(new Date("2026-12-01T00:00:00Z"))).map((i) => [i.siteId, i.kind, i.usualPerHour])).toEqual([
      ["s1", "refused", null],
      ["s2", "stopped", 2.5],
    ]);
  });

  it("lists collector signals seen since the given time, and the jobs' newest traces", async () => {
    expect(await reader.signals(new Date("2026-12-06T00:00:00Z"))).toEqual([
      { siteId: "s1", domain: "ada.dev", owner: { id: "u1", email: "ada@example.com" }, signal: "origin_not_allowed", detail: "https://shop.ada.dev", firstSeenAt: new Date("2026-12-12T09:00:00Z"), lastSeenAt: new Date("2026-12-12T10:00:00Z"), seen: 40 },
    ]);
    const jobs = await reader.jobs(new Date("2026-12-13T00:00:00Z"));
    expect(jobs).toMatchObject({ reportSentAt: null, reportsLastWeek: 0, usageAlertAt: null, trafficAlertAt: null, healthEmailAt: new Date("2026-12-12T09:00:00Z"), exports: { total: 0, failing: 0, lastRunAt: null } });
    expect(jobs.usageCountedAt).toBeInstanceOf(Date);
  });

  it("lists the waitlist newest first and spots who made an account since", async () => {
    expect(await reader.waitlist()).toEqual([
      {
        email: "zed@example.com",
        source: "",
        createdAt: new Date("2026-11-25T00:00:00Z"),
        signedUpAt: null,
      },
      {
        email: "ada@example.com",
        source: "/pricing",
        createdAt: new Date("2026-11-20T00:00:00Z"),
        signedUpAt: new Date("2026-12-01T00:00:00Z"),
      },
    ]);
  });
});
