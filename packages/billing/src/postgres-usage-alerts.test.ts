import { readFileSync } from "node:fs";
import { Pool } from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createPostgresBillingStore } from "./postgres-store";
import { createPostgresUsageAlertStore } from "./postgres-usage-alerts";

// Runs against a real Postgres when TEST_DATABASE_URL is set (CI does); skipped otherwise.
const url = process.env.TEST_DATABASE_URL;
const sql = (f: string) => readFileSync(new URL(`../../../db/postgres/${f}`, import.meta.url), "utf8");
const SCHEMA = "usage_alerts_test";
const DEC = new Date("2026-12-01T00:00:00Z");
const JAN = new Date("2027-01-01T00:00:00Z");

describe.skipIf(!url)("postgres usage alert store", () => {
  let pool: Pool;
  beforeAll(async () => {
    const setup = new Pool({ connectionString: url });
    await setup.query(`DROP SCHEMA IF EXISTS ${SCHEMA} CASCADE`);
    await setup.query(`CREATE SCHEMA ${SCHEMA}`);
    await setup.end();
    pool = new Pool({ connectionString: url, options: `-c search_path=${SCHEMA}` });
    for (const f of ["001_auth.sql", "003_billing.sql", "023_subscription_changes.sql", "012_usage_alerts.sql"]) await pool.query(sql(f));
  });
  beforeEach(async () => {
    await pool.query("TRUNCATE usage_alerts, subscriptions, workspaces CASCADE");
    await pool.query("INSERT INTO workspaces (id, name) VALUES ('w1', 'one'), ('w2', 'two')");
  });
  afterAll(async () => { await pool?.end(); });

  it("claims each workspace, month and threshold once", async () => {
    const store = createPostgresUsageAlertStore(pool);
    expect(await store.claim("w1", DEC, 80)).toBe(true);
    expect(await store.claim("w1", DEC, 80)).toBe(false);
    expect(await store.claim("w1", DEC, 100)).toBe(true);
    expect(await store.claim("w1", JAN, 80)).toBe(true);
    expect(await store.claim("w2", DEC, 80)).toBe(true);
  });

  it("lets only one of two concurrent claims win", async () => {
    const store = createPostgresUsageAlertStore(pool);
    const results = await Promise.all([store.claim("w1", DEC, 80), store.claim("w1", DEC, 80)]);
    expect(results.filter(Boolean)).toHaveLength(1);
  });

  it("can release a claim so it is retried", async () => {
    const store = createPostgresUsageAlertStore(pool);
    await store.claim("w1", DEC, 100);
    await store.release("w1", DEC, 100);
    expect(await store.claim("w1", DEC, 100)).toBe(true);
  });

  it("lists workspaces that have a subscription", async () => {
    await createPostgresBillingStore(pool).insertIfAbsent({
      workspaceId: "w2", planId: "300k", interval: "month", status: "trialing", provider: null, providerSubscriptionId: null,
      providerCustomerId: null, trialEndsAt: JAN, currentPeriodEnd: null, cancelAtPeriodEnd: false, scheduledChange: null, lastEventAt: DEC,
    });
    expect(await createPostgresUsageAlertStore(pool).listWorkspaceIds()).toEqual(["w2"]);
  });
});
