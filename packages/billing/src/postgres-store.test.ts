import { readFileSync } from "node:fs";
import { Pool } from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createPostgresBillingStore } from "./postgres-store";
import type { Subscription } from "./subscription";

// Runs against a real Postgres when TEST_DATABASE_URL is set (CI does); skipped otherwise.
const url = process.env.TEST_DATABASE_URL;
const sql = (f: string) => readFileSync(new URL(`../../../db/postgres/${f}`, import.meta.url), "utf8");

/**
 * 023 adds its check constraint only if no constraint of that name exists, and pg_constraint spans every schema.
 * Production has one schema, but here another suite's schema in the same database may already hold the name, and
 * this schema would be left without the check. So the lookup is narrowed to this suite's schema.
 */
function subscriptionChangesInThisSchema(): string {
  const file = sql("023_subscription_changes.sql");
  const lookup = "FROM pg_constraint WHERE conname = 'subscriptions_scheduled_change_check'";
  if (!file.includes(lookup)) throw new Error("023_subscription_changes.sql changed: update this test's setup");
  return file.replace(lookup, "FROM pg_constraint WHERE connamespace = current_schema()::regnamespace AND conname = 'subscriptions_scheduled_change_check'");
}
const SCHEMA = "billing_test";
const T0 = new Date("2026-12-04T10:00:00Z");

const sub = (over: Partial<Subscription> = {}): Subscription => ({
  workspaceId: "w1", planId: "1m", interval: "month", status: "active", provider: "dodo",
  providerSubscriptionId: "sub_1", providerCustomerId: "cus_1", trialEndsAt: null,
  currentPeriodEnd: new Date("2027-01-04T10:00:00Z"), cancelAtPeriodEnd: false, scheduledChange: null, lastEventAt: T0, ...over,
});

describe.skipIf(!url)("postgres billing store", () => {
  let pool: Pool;
  beforeAll(async () => {
    // Own schema, so this suite never races other packages' Postgres tests (pnpm runs packages in parallel).
    const setup = new Pool({ connectionString: url });
    await setup.query(`DROP SCHEMA IF EXISTS ${SCHEMA} CASCADE`);
    await setup.query(`CREATE SCHEMA ${SCHEMA}`);
    await setup.end();
    pool = new Pool({ connectionString: url, options: `-c search_path=${SCHEMA}` });
    await pool.query(sql("001_auth.sql"));
    await pool.query(sql("003_billing.sql"));
    await pool.query(subscriptionChangesInThisSchema());
  });
  beforeEach(async () => {
    await pool.query("TRUNCATE billing_events, subscriptions, workspaces CASCADE");
    await pool.query("INSERT INTO workspaces (id, name) VALUES ('w1', 'one'), ('w2', 'two')");
  });
  afterAll(async () => { await pool?.end(); });

  it("inserts once and round-trips every field", async () => {
    const store = createPostgresBillingStore(pool);
    const trial = sub({ status: "trialing", provider: null, providerSubscriptionId: null, providerCustomerId: null, trialEndsAt: new Date("2026-12-11T10:00:00Z"), currentPeriodEnd: null });
    expect(await store.insertIfAbsent(trial)).toBe(true);
    expect(await store.insertIfAbsent(sub())).toBe(false);
    expect(await store.getSubscription("w1")).toEqual(trial);
    expect(await store.getSubscription("w2")).toBeNull();
  });

  it("round-trips a pending cancellation and a scheduled change, and clears them", async () => {
    const store = createPostgresBillingStore(pool);
    const scheduled = sub({ cancelAtPeriodEnd: true, scheduledChange: { planId: "300k", interval: "year", effectiveAt: new Date("2027-01-04T10:00:00Z") } });
    await store.saveIfNewer(scheduled);
    expect(await store.getSubscription("w1")).toEqual(scheduled);
    const cleared = sub({ lastEventAt: new Date(T0.getTime() + 1000) });
    await store.saveIfNewer(cleared);
    expect(await store.getSubscription("w1")).toEqual(cleared);
    // Half a scheduled change is refused by the schema.
    await expect(pool.query("UPDATE subscriptions SET scheduled_plan_id = '1m' WHERE workspace_id = 'w1'")).rejects.toThrow();
  });

  it("only overwrites with newer events, atomically", async () => {
    const store = createPostgresBillingStore(pool);
    expect(await store.saveIfNewer(sub({ status: "cancelled", lastEventAt: new Date(T0.getTime() + 1000) }))).toBe(true);
    expect(await store.saveIfNewer(sub({ status: "active" }))).toBe(false);
    expect((await store.getSubscription("w1"))?.status).toBe("cancelled");
    expect(await store.saveIfNewer(sub({ status: "expired", lastEventAt: new Date(T0.getTime() + 2000) }))).toBe(true);
    expect(await store.findByProviderSubscriptionId("dodo", "sub_1")).toMatchObject({ workspaceId: "w1", status: "expired" });
    expect(await store.findByProviderSubscriptionId("dodo", "sub_x")).toBeNull();
  });

  it("records each provider event id once", async () => {
    const store = createPostgresBillingStore(pool);
    expect(await store.markEventProcessed("dodo", "msg_1")).toBe(true);
    expect(await store.markEventProcessed("dodo", "msg_1")).toBe(false);
    expect(await store.markEventProcessed("other", "msg_1")).toBe(true);
  });

  it("enforces the schema's invariants", async () => {
    const store = createPostgresBillingStore(pool);
    await expect(store.saveIfNewer(sub({ workspaceId: "missing" }))).rejects.toThrow();
    await expect(store.saveIfNewer(sub({ status: "weird" as Subscription["status"] }))).rejects.toThrow();
    await store.saveIfNewer(sub());
    // One provider subscription cannot belong to two workspaces.
    await expect(store.saveIfNewer(sub({ workspaceId: "w2" }))).rejects.toThrow();
  });
});
