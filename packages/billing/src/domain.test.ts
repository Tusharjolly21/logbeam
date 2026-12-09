import { describe, expect, it } from "vitest";
import { CatalogError, DEFAULT_CATALOG, classifyPlanChange, createCatalog, findPlan, type Plan } from "./plans";
import { inCardTrial, resolveEntitlement, retentionMonthsFor, stillBilling, trialEligible, type Subscription } from "./subscription";
import { evaluateUsage, usagePeriod } from "./usage";

const plan = (id: string, monthlyEvents: number): Plan => ({
  id, name: id, monthlyEvents, sites: 1, seats: 1, retentionMonths: 12, priceCents: { month: 100, year: 1000 },
});
const NOW = new Date("2026-12-04T10:00:00Z");
const DAY = 86_400_000;
const sub = (over: Partial<Subscription> = {}): Subscription => ({
  workspaceId: "w1", planId: "1m", interval: "month", status: "active", provider: "dodo",
  providerSubscriptionId: "sub_1", providerCustomerId: "cus_1", trialEndsAt: null,
  currentPeriodEnd: new Date(NOW.getTime() + 10 * DAY), cancelAtPeriodEnd: false, scheduledChange: null, lastEventAt: NOW, ...over,
});

describe("plan catalog", () => {
  it("ships the spec's launch ladder with yearly at 10x monthly", () => {
    expect(DEFAULT_CATALOG.plans.map((p) => [p.id, p.monthlyEvents, p.priceCents.month])).toEqual([
      ["300k", 300_000, 900], ["1m", 1_000_000, 1500], ["2m", 2_000_000, 2900],
      ["5m", 5_000_000, 4900], ["10m", 10_000_000, 7900], ["20m", 20_000_000, 14900],
    ]);
    expect(DEFAULT_CATALOG.plans.every((p) => p.priceCents.year === p.priceCents.month * 10)).toBe(true);
    expect(DEFAULT_CATALOG.trial).toEqual({ days: 14 });
    expect(DEFAULT_CATALOG.free).toBeUndefined();
  });

  it("rejects bad config at construction", () => {
    const trial = { days: 14 };
    expect(() => createCatalog({ plans: [], trial })).toThrow(CatalogError);
    expect(() => createCatalog({ plans: [plan("a", 10), plan("a", 20)], trial })).toThrow(/duplicate/);
    expect(() => createCatalog({ plans: [plan("a", 20), plan("b", 10)], trial })).toThrow(/increasing/);
    expect(() => createCatalog({ plans: [plan("a", 10)], trial: { days: -1 } })).toThrow(/trial days/);
    expect(() => createCatalog({ plans: [plan("A B", 10)], trial })).toThrow(/invalid plan id/);
    expect(() => createCatalog({ plans: [plan("a", 1.5)], trial })).toThrow(/non-integer/);
  });

  it("supports an optional free plan and finds it by id", () => {
    const c = createCatalog({ plans: [plan("a", 100)], trial: { days: 14 }, free: plan("free", 10) });
    expect(findPlan(c, "free")?.monthlyEvents).toBe(10);
    expect(findPlan(c, "nope")).toBeUndefined();
  });
});

describe("resolveEntitlement", () => {
  const withFree = createCatalog({ plans: [plan("1m", 1_000_000)], trial: { days: 14 }, free: plan("free", 10_000) });

  it("gives nothing without a subscription unless a free plan exists", () => {
    expect(resolveEntitlement(null, DEFAULT_CATALOG, NOW)).toMatchObject({ source: "none", monthlyEvents: 0 });
    expect(resolveEntitlement(null, withFree, NOW)).toMatchObject({ source: "free", monthlyEvents: 10_000 });
  });

  it("honours a trial until it ends", () => {
    const t = sub({ status: "trialing", planId: "300k", provider: null, providerSubscriptionId: null, trialEndsAt: new Date(NOW.getTime() + DAY) });
    expect(resolveEntitlement(t, DEFAULT_CATALOG, NOW)).toMatchObject({ source: "trial", monthlyEvents: 300_000 });
    expect(resolveEntitlement(t, DEFAULT_CATALOG, new Date(NOW.getTime() + 2 * DAY)).source).toBe("none");
  });

  it("calls a provider subscription a trial until its first charge, with the plan's full limits", () => {
    const card = sub({ status: "active", trialEndsAt: new Date(NOW.getTime() + DAY) });
    expect(inCardTrial(card, NOW)).toBe(true);
    expect(resolveEntitlement(card, DEFAULT_CATALOG, NOW)).toMatchObject({ source: "trial", monthlyEvents: 1_000_000 });
    // After the trial end the provider has charged (or will move it to on_hold/past_due): it is paid.
    expect(resolveEntitlement(card, DEFAULT_CATALOG, new Date(NOW.getTime() + 2 * DAY)).source).toBe("paid");
    expect(inCardTrial(sub({ status: "past_due", trialEndsAt: new Date(NOW.getTime() + DAY) }), NOW)).toBe(false);
    expect(inCardTrial(sub({ status: "trialing", provider: null, trialEndsAt: new Date(NOW.getTime() + DAY) }), NOW)).toBe(false);
  });

  it("offers the card trial only to a workspace that never had a provider subscription", () => {
    expect(trialEligible(null)).toBe(true);
    expect(trialEligible(sub({ status: "trialing", provider: null }))).toBe(true);
    expect(trialEligible(sub({ status: "expired" }))).toBe(false);
  });

  it("keeps access while active or past due, and until the paid period ends after cancelling", () => {
    expect(resolveEntitlement(sub(), DEFAULT_CATALOG, NOW)).toMatchObject({ source: "paid", monthlyEvents: 1_000_000, sites: 5 });
    expect(resolveEntitlement(sub({ status: "past_due" }), DEFAULT_CATALOG, NOW).source).toBe("paid");
    expect(resolveEntitlement(sub({ status: "cancelled" }), DEFAULT_CATALOG, NOW).source).toBe("paid");
    expect(resolveEntitlement(sub({ status: "cancelled" }), DEFAULT_CATALOG, new Date(NOW.getTime() + 11 * DAY)).source).toBe("none");
    expect(resolveEntitlement(sub({ status: "cancelled", currentPeriodEnd: null }), DEFAULT_CATALOG, NOW).source).toBe("none");
  });

  it("drops to the fallback when on hold, expired, or on a plan missing from the catalog", () => {
    expect(resolveEntitlement(sub({ status: "on_hold" }), withFree, NOW).source).toBe("free");
    expect(resolveEntitlement(sub({ status: "expired" }), DEFAULT_CATALOG, NOW).source).toBe("none");
    expect(resolveEntitlement(sub({ planId: "retired" }), DEFAULT_CATALOG, NOW).source).toBe("none");
  });
});

describe("evaluateUsage (soft limit)", () => {
  it("warns at 80%, flags over at 100%, blocks at 120%", () => {
    expect(evaluateUsage(799, 1000)).toEqual({ used: 799, limit: 1000, hardCap: 1200, level: "ok" });
    expect(evaluateUsage(800, 1000).level).toBe("warning");
    expect(evaluateUsage(1000, 1000).level).toBe("over");
    expect(evaluateUsage(1199, 1000).level).toBe("over");
    expect(evaluateUsage(1200, 1000).level).toBe("blocked");
  });
  it("blocks immediately with no entitlement", () => {
    expect(evaluateUsage(0, 0).level).toBe("blocked");
  });
  it("accepts a custom policy", () => {
    expect(evaluateUsage(1000, 1000, { warnAt: 0.5, hardCapAt: 1 }).level).toBe("blocked");
  });
});

describe("usagePeriod", () => {
  it("is the UTC calendar month, including across year end", () => {
    expect(usagePeriod(new Date("2026-12-31T23:59:59Z"))).toEqual({
      start: new Date("2026-12-01T00:00:00Z"), end: new Date("2027-01-01T00:00:00Z"),
    });
  });
});

describe("retentionMonthsFor", () => {
  const withFree = createCatalog({
    plans: [{ ...plan("1m", 1_000_000), retentionMonths: 24 }],
    trial: { days: 14 },
    free: { ...plan("free", 10_000), retentionMonths: 6 },
  });

  it("follows the plan the workspace is entitled to", () => {
    expect(retentionMonthsFor(sub({ planId: "300k" }), DEFAULT_CATALOG, NOW)).toBe(12);
    expect(retentionMonthsFor(sub({ planId: "2m" }), DEFAULT_CATALOG, NOW)).toBe(24);
    expect(retentionMonthsFor(sub({ planId: "20m" }), DEFAULT_CATALOG, NOW)).toBe(48);
  });

  it("keeps the last plan's retention when access lapses, so paying late loses no history", () => {
    expect(retentionMonthsFor(sub({ planId: "10m", status: "on_hold" }), DEFAULT_CATALOG, NOW)).toBe(48);
    expect(retentionMonthsFor(sub({ planId: "2m", status: "expired" }), DEFAULT_CATALOG, NOW)).toBe(24);
    const lapsedTrial = sub({ status: "trialing", planId: "300k", trialEndsAt: new Date(NOW.getTime() - DAY) });
    expect(retentionMonthsFor(lapsedTrial, DEFAULT_CATALOG, NOW)).toBe(12);
  });

  it("uses the free plan once a paid plan has ended, when there is one", () => {
    expect(retentionMonthsFor(sub({ status: "expired" }), withFree, NOW)).toBe(6);
    expect(retentionMonthsFor(null, withFree, NOW)).toBe(6);
  });

  it("keeps everything with no subscription and no free plan, or a plan missing from the catalog", () => {
    expect(retentionMonthsFor(null, DEFAULT_CATALOG, NOW)).toBeNull();
    expect(retentionMonthsFor(sub({ planId: "retired", status: "expired" }), DEFAULT_CATALOG, NOW)).toBeNull();
  });
});

describe("stillBilling", () => {
  it("is true only for a paid subscription the provider may still charge", () => {
    const paid = { provider: "dodo", providerSubscriptionId: "s1" };
    expect(stillBilling(null)).toBe(false);
    expect(stillBilling(sub({ status: "trialing", provider: null }))).toBe(false);
    // A card trial counts: the provider charges the card when it ends.
    expect(stillBilling(sub({ ...paid, status: "active", trialEndsAt: new Date(NOW.getTime() + DAY) }))).toBe(true);
    for (const status of ["active", "past_due", "on_hold"] as const) expect(stillBilling(sub({ ...paid, status }))).toBe(true);
    for (const status of ["cancelled", "expired"] as const) expect(stillBilling(sub({ ...paid, status }))).toBe(false);
  });
});

describe("classifyPlanChange", () => {
  const c = (from: string, fi: "month" | "year", to: string, ti: "month" | "year") =>
    classifyPlanChange(DEFAULT_CATALOG, { planId: from, interval: fi }, { planId: to, interval: ti });

  it("ranks by monthly events first, then yearly over monthly", () => {
    expect(c("1m", "month", "2m", "month")).toBe("upgrade");
    expect(c("2m", "year", "1m", "year")).toBe("downgrade");
    expect(c("1m", "month", "1m", "year")).toBe("upgrade");
    expect(c("1m", "year", "1m", "month")).toBe("downgrade");
    expect(c("1m", "month", "1m", "month")).toBe("same");
    // More events wins even when the billing period gets shorter.
    expect(c("1m", "year", "2m", "month")).toBe("upgrade");
    expect(c("2m", "month", "1m", "year")).toBe("downgrade");
  });

  it("returns null for a plan outside the catalog", () => {
    expect(c("retired", "month", "1m", "month")).toBeNull();
    expect(c("1m", "month", "free", "month")).toBeNull();
  });
});
