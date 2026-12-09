import { readFileSync } from "node:fs";
import { createAuthService, createPostgresStore } from "@logbeam/auth";
import {
  DEFAULT_CATALOG,
  createBillingService,
  createFixedUsage,
  createPostgresBillingStore,
  createPostgresUsageAlertStore,
  createUsageAlerts,
} from "@logbeam/billing";
import { createMemoryMailer } from "@logbeam/mailer";
import { Pool } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createUsageAlertNotifier } from "./usage-emails";

// The whole quota-email path on a real Postgres: subscriptions, workspace admins, the sent-alert ledger.
const url = process.env.TEST_DATABASE_URL;
const SCHEMA = "web_usage_alerts_test";
const sql = (f: string) => readFileSync(new URL(`../../../db/postgres/${f}`, import.meta.url), "utf8");

describe.skipIf(!url)("usage alerts end to end", () => {
  let pool: Pool;
  beforeAll(async () => {
    const setup = new Pool({ connectionString: url });
    await setup.query(`DROP SCHEMA IF EXISTS ${SCHEMA} CASCADE`);
    await setup.query(`CREATE SCHEMA ${SCHEMA}`);
    await setup.end();
    pool = new Pool({ connectionString: url, options: `-c search_path=${SCHEMA}` });
    for (const f of ["001_auth.sql", "003_billing.sql", "023_subscription_changes.sql", "011_email_auth.sql", "012_usage_alerts.sql", "020_account.sql"]) await pool.query(sql(f));
  });
  afterAll(async () => { await pool?.end(); });

  it("emails the workspace owner once at 80% and once at 100%", async () => {
    const now = () => new Date("2026-12-07T10:00:00Z");
    const authStore = createPostgresStore(pool);
    const up = await createAuthService({ store: authStore }).signUp("owner@example.com", "correct horse battery");
    if (!up.ok) throw new Error(up.error);
    const workspaceId = (await authStore.firstWorkspaceFor(up.value.user.id))!.id;

    const usage = createFixedUsage();
    const billing = createBillingService({ store: createPostgresBillingStore(pool), catalog: DEFAULT_CATALOG, usage, now });
    // A card trial on the 300K plan, as Dodo reports it after checkout.
    await createPostgresBillingStore(pool).insertIfAbsent({
      workspaceId, planId: "300k", interval: "month", status: "active", provider: "dodo", providerSubscriptionId: "sub_1",
      providerCustomerId: "cus_1", trialEndsAt: new Date("2026-12-21T10:00:00Z"), currentPeriodEnd: new Date("2026-12-21T10:00:00Z"),
      cancelAtPeriodEnd: false, scheduledChange: null, lastEventAt: now(),
    });

    const mailer = createMemoryMailer();
    const store = createPostgresUsageAlertStore(pool);
    const alerts = createUsageAlerts({
      status: billing.getStatus,
      store,
      workspaces: () => store.listWorkspaceIds(),
      notifier: createUsageAlertNotifier({
        mailer,
        baseUrl: "https://app.logbeam.io",
        recipients: async (id) => (await authStore.listWorkspaceAdmins(id)).map((u) => u.email),
      }),
    });

    usage.set(workspaceId, 100_000);
    expect(await alerts.run()).toEqual({ checked: 1, sent: 0, failed: 0 });
    usage.set(workspaceId, 250_000);
    expect(await alerts.run()).toEqual({ checked: 1, sent: 1, failed: 0 });
    expect(await alerts.run()).toEqual({ checked: 1, sent: 0, failed: 0 });
    usage.set(workspaceId, 301_000);
    expect(await alerts.run()).toEqual({ checked: 1, sent: 1, failed: 0 });

    expect(mailer.outbox.map((m) => [m.to, m.subject])).toEqual([
      ["owner@example.com", "You have used 80% of your LogBeam events for December"],
      ["owner@example.com", "You have reached your LogBeam event limit for December"],
    ]);
    const ledger = await pool.query("SELECT threshold FROM usage_alerts ORDER BY threshold");
    expect(ledger.rows.map((r) => r.threshold)).toEqual([80, 100]);
  });
});
