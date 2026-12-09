import { readFileSync } from "node:fs";
import { Pool } from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { grantComplimentaryPlan, GrantError } from "./complimentary";
import { DEFAULT_CATALOG } from "./plans";
import { createPostgresBillingStore } from "./postgres-store";
import { complimentarySubscription, isComplimentary, resolveEntitlement, stillBilling, type Subscription } from "./subscription";

const T0 = new Date("2026-12-09T10:00:00Z");

describe("complimentary plan", () => {
  it("counts as paid on its plan, never ends and charges nothing", () => {
    const sub = complimentarySubscription("w1", "20m", T0);
    expect(isComplimentary(sub)).toBe(true);
    const later = new Date("2030-01-01T00:00:00Z");
    expect(resolveEntitlement(sub, DEFAULT_CATALOG, later)).toMatchObject({ source: "paid", monthlyEvents: 20_000_000 });
    // Nobody charges it: the workspace may be deleted, and a checkout may replace it.
    expect(stillBilling(sub)).toBe(false);
  });
});

// Runs against a real Postgres when TEST_DATABASE_URL is set (CI does); skipped otherwise.
const url = process.env.TEST_DATABASE_URL;
const sql = (f: string) => readFileSync(new URL(`../../../db/postgres/${f}`, import.meta.url), "utf8");
const SCHEMA = "billing_comp_test";

describe.skipIf(!url)("grantComplimentaryPlan", () => {
  let pool: Pool;
  beforeAll(async () => {
    const setup = new Pool({ connectionString: url });
    await setup.query(`DROP SCHEMA IF EXISTS ${SCHEMA} CASCADE`);
    await setup.query(`CREATE SCHEMA ${SCHEMA}`);
    await setup.end();
    pool = new Pool({ connectionString: url, options: `-c search_path=${SCHEMA}` });
    for (const f of ["001_auth.sql", "003_billing.sql", "023_subscription_changes.sql"]) await pool.query(sql(f));
  });
  beforeEach(async () => {
    await pool.query("TRUNCATE subscriptions, memberships, users, workspaces CASCADE");
    await pool.query("INSERT INTO users (id, email, password_hash) VALUES ('u1', 'Founder@Example.com', 'x'), ('u2', 'other@example.com', 'x')");
    await pool.query("INSERT INTO workspaces (id, name) VALUES ('w1', 'Mine'), ('w2', 'Second'), ('w3', 'Not mine')");
    await pool.query("INSERT INTO memberships (workspace_id, user_id, role) VALUES ('w1', 'u1', 'owner'), ('w2', 'u1', 'owner'), ('w3', 'u2', 'owner'), ('w3', 'u1', 'admin')");
  });
  afterAll(async () => { await pool?.end(); });

  const grant = (now = T0) => grantComplimentaryPlan(pool, { email: " founder@example.com ", planId: "20m", catalog: DEFAULT_CATALOG, now });

  it("gives every workspace the person owns the plan, and only those", async () => {
    const results = await grant();
    expect(results.map((r) => [r.workspaceName, r.outcome])).toEqual([["Mine", "granted"], ["Second", "granted"]]);
    const store = createPostgresBillingStore(pool);
    expect(await store.getSubscription("w1")).toMatchObject({ provider: "logbeam", planId: "20m", status: "active", currentPeriodEnd: null });
    expect(await store.getSubscription("w3")).toBeNull();
    // Safe to run again.
    expect((await grant()).map((r) => r.outcome)).toEqual(["unchanged", "unchanged"]);
  });

  it("replaces a lapsed trial even when its stored time is later, and leaves a paying plan alone", async () => {
    const store = createPostgresBillingStore(pool);
    const lapsed: Subscription = { ...complimentarySubscription("w1", "1m", T0), status: "expired", provider: "dodo", providerSubscriptionId: "sub_old", lastEventAt: new Date("2026-12-10T00:00:00Z") };
    const paying: Subscription = { ...lapsed, workspaceId: "w2", status: "active", providerSubscriptionId: "sub_paid", providerCustomerId: "cus_1" };
    await store.saveIfNewer(lapsed);
    await store.saveIfNewer(paying);
    expect((await grant()).map((r) => r.outcome)).toEqual(["granted", "kept_paid"]);
    expect(await store.getSubscription("w1")).toMatchObject({ provider: "logbeam", status: "active" });
    expect(await store.getSubscription("w2")).toMatchObject({ provider: "dodo", providerSubscriptionId: "sub_paid" });
    // A trial cancelled after a test checkout would end on its own and leave the workspace without a plan: replaced.
    await store.saveIfNewer({ ...paying, cancelAtPeriodEnd: true, lastEventAt: new Date("2026-12-10T00:00:01Z") });
    expect((await grant()).map((r) => r.outcome)).toEqual(["unchanged", "granted"]);
  });

  it("refuses an unknown plan or an address that owns nothing", async () => {
    await expect(grantComplimentaryPlan(pool, { email: "founder@example.com", planId: "nope", catalog: DEFAULT_CATALOG })).rejects.toBeInstanceOf(GrantError);
    await expect(grantComplimentaryPlan(pool, { email: "nobody@example.com", planId: "20m", catalog: DEFAULT_CATALOG })).rejects.toThrow(/No workspace is owned/);
  });
});
