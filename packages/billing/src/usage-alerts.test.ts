import { describe, expect, it } from "vitest";
import { createFixedUsage, createMemoryBillingStore } from "./memory-store";
import { DEFAULT_CATALOG } from "./plans";
import { createBillingService } from "./service";
import { createMemoryUsageAlertStore, createUsageAlerts, type UsageAlert } from "./usage-alerts";

const DAY = 86_400_000;
const T0 = new Date("2026-12-07T10:00:00Z");

async function setup(opts: { failSends?: number } = {}) {
  let t = T0.getTime();
  const now = () => new Date(t);
  const billingStore = createMemoryBillingStore();
  const usage = createFixedUsage();
  const billing = createBillingService({ store: billingStore, catalog: DEFAULT_CATALOG, usage, now });
  const sent: UsageAlert[] = [];
  let failures = opts.failSends ?? 0;
  const errors: unknown[] = [];
  const alerts = createUsageAlerts({
    status: billing.getStatus,
    store: createMemoryUsageAlertStore(),
    workspaces: async () => ["w1", "w2"],
    notifier: {
      async send(alert) {
        if (failures > 0) { failures--; throw new Error("mail down"); }
        sent.push(alert);
      },
    },
    onError: (e) => errors.push(e),
  });
  for (const workspaceId of ["w1", "w2"]) {
    await billingStore.insertIfAbsent({
      workspaceId, planId: "300k", interval: "month", status: "active", provider: "dodo", providerSubscriptionId: `sub_${workspaceId}`,
      providerCustomerId: null, trialEndsAt: null, currentPeriodEnd: new Date("2027-06-01T00:00:00Z"), cancelAtPeriodEnd: false,
      scheduledChange: null, lastEventAt: T0,
    });
  }
  return { alerts, usage, sent, errors, billing, advance: (ms: number) => void (t += ms) };
}

// The 300K plan allows 300,000 events a month.
describe("usage alerts", () => {
  it("sends nothing below 80%", async () => {
    const { alerts, usage, sent } = await setup();
    usage.set("w1", 239_999);
    expect(await alerts.checkWorkspace("w1")).toBe("none");
    expect(sent).toHaveLength(0);
  });

  it("sends the 80% alert once per month", async () => {
    const { alerts, usage, sent } = await setup();
    usage.set("w1", 240_000);
    expect(await alerts.checkWorkspace("w1")).toBe("sent");
    expect(await alerts.checkWorkspace("w1")).toBe("already_sent");
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({ workspaceId: "w1", threshold: 80, usage: { used: 240_000, limit: 300_000 }, plan: { id: "300k" } });
    expect(sent[0]!.period.start).toEqual(new Date("2026-12-01T00:00:00Z"));
  });

  it("sends the 100% alert after the 80% one", async () => {
    const { alerts, usage, sent } = await setup();
    usage.set("w1", 250_000);
    await alerts.checkWorkspace("w1");
    usage.set("w1", 300_000);
    expect(await alerts.checkWorkspace("w1")).toBe("sent");
    expect(sent.map((a) => a.threshold)).toEqual([80, 100]);
  });

  it("jumps straight to 100% without a stale 80% alert", async () => {
    const { alerts, usage, sent } = await setup();
    usage.set("w1", 400_000);
    await alerts.checkWorkspace("w1");
    await alerts.checkWorkspace("w1");
    expect(sent.map((a) => a.threshold)).toEqual([100]);
  });

  it("alerts again in the next month", async () => {
    const { alerts, usage, sent, advance } = await setup();
    usage.set("w1", 240_000);
    await alerts.checkWorkspace("w1");
    advance(25 * DAY); // January 1st: a new metering period
    expect(await alerts.checkWorkspace("w1")).toBe("sent");
    expect(sent).toHaveLength(2);
  });

  it("never alerts a workspace without a plan, whose limit is 0", async () => {
    const { alerts, usage, sent } = await setup();
    usage.set("w3", 10); // never started a trial or paid
    expect(await alerts.checkWorkspace("w3")).toBe("none");
    expect(sent).toHaveLength(0);
  });

  it("retries on the next check when sending failed", async () => {
    const { alerts, usage, sent, errors } = await setup({ failSends: 1 });
    usage.set("w1", 240_000);
    expect(await alerts.checkWorkspace("w1")).toBe("failed");
    expect(errors).toHaveLength(1);
    expect(await alerts.checkWorkspace("w1")).toBe("sent");
    expect(sent).toHaveLength(1);
  });

  it("reuses a status the caller already has", async () => {
    const { alerts, usage, sent, billing } = await setup();
    usage.set("w1", 240_000);
    const status = await billing.getStatus("w1");
    usage.set("w1", 0);
    expect(await alerts.checkWorkspace("w1", status)).toBe("sent");
    expect(sent).toHaveLength(1);
  });

  it("checks every workspace and keeps going past failures", async () => {
    const { alerts, usage, sent } = await setup({ failSends: 1 });
    usage.set("w1", 240_000);
    usage.set("w2", 300_000);
    expect(await alerts.run()).toEqual({ checked: 2, sent: 1, failed: 1 });
    expect(sent.map((a) => [a.workspaceId, a.threshold])).toEqual([["w2", 100]]);
  });
});
