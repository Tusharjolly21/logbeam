import { DEFAULT_CATALOG } from "@logbeam/billing";
import { describe, expect, it } from "vitest";
import { atRisk, monthlyCents, planMix, revenueSummary, toRevenueRow, trialsBySoonest, usd } from "./revenue";
import type { PlanRecord, SubscriptionRecord } from "./types";

const NOW = new Date("2026-12-13T09:00:00Z");
const DAY = 86_400_000;
const at = (d: number) => new Date(NOW.getTime() + d * DAY);
let n = 0;
const sub = (p: Partial<PlanRecord>): SubscriptionRecord => {
  n += 1;
  return {
    workspaceId: `w${n}`,
    workspaceName: `W${n}`,
    owner: { id: `u${n}`, email: `u${n}@x.com`, name: null },
    plan: { planId: "1m", interval: "month", status: "active", provider: "polar", trialEndsAt: null, currentPeriodEnd: at(20), cancelAtPeriodEnd: false, ...p },
    lastEventAt: at(-n),
  };
};

const subs = [
  sub({}), // 1M monthly paying, $15
  sub({ planId: "2m", interval: "year" }), // $290 a year = $24.17 a month
  sub({ trialEndsAt: at(2), planId: "300k" }), // trial, $9 waiting
  sub({ trialEndsAt: at(10) }), // trial, $15 waiting
  sub({ status: "past_due", planId: "300k", trialEndsAt: at(-20) }), // failing, still counted; a finished trial that converted
  sub({ cancelAtPeriodEnd: true, currentPeriodEnd: at(4) }), // cancelling, still counted
  sub({ status: "on_hold", planId: "300k" }), // on hold: not counted
  sub({ status: "expired", trialEndsAt: at(-30) }), // ended: a finished trial that did not convert
  sub({ provider: "logbeam", planId: "20m", interval: "year", currentPeriodEnd: null }), // free from LogBeam
];
const rows = subs.map((s) => toRevenueRow(s, DEFAULT_CATALOG, NOW));

describe("admin revenue", () => {
  it("prices a yearly plan as a twelfth a month", () => {
    expect(monthlyCents(subs[0]!, DEFAULT_CATALOG)).toBe(1500);
    expect(monthlyCents(subs[1]!, DEFAULT_CATALOG)).toBe(2417);
    expect(monthlyCents(sub({ planId: "gone" }), DEFAULT_CATALOG)).toBe(0);
  });

  it("counts only plans that bring money in now", () => {
    expect(rows.map((r) => r.monthlyCents)).toEqual([1500, 2417, 0, 0, 900, 1500, 0, 0, 0]);
    expect(rows[2]!.listMonthlyCents).toBe(900);
    expect(rows[8]!.listMonthlyCents).toBe(0);
    expect(rows[6]!.onHold).toBe(true);
  });

  it("sums the headline figures", () => {
    const s = revenueSummary(rows, subs, NOW);
    expect(s).toMatchObject({ mrrCents: 6317, arrCents: 75804, paying: 4, averageCents: 1579, trials: 2, trialMrrCents: 2400, trialsEndingThisWeek: 1, cancelling: 1, failing: 2, free: 1 });
    expect(s.atRiskCents).toBe(900 + 1500 + 900);
    expect(s.trialToPaid).toEqual({ converted: 1, ended: 2, rate: 0.5 });
  });

  it("has no trial-to-paid rate before any trial ended", () => {
    const fresh = [sub({ trialEndsAt: at(5) })];
    expect(revenueSummary(fresh.map((s) => toRevenueRow(s, DEFAULT_CATALOG, NOW)), fresh, NOW).trialToPaid).toBeNull();
  });

  it("groups paying and trialing workspaces by plan, biggest revenue first", () => {
    expect(planMix(rows, subs, DEFAULT_CATALOG)).toEqual([
      { planId: "1m", name: "1M", paying: 2, trials: 1, mrrCents: 3000 },
      { planId: "2m", name: "2M", paying: 1, trials: 0, mrrCents: 2417 },
      { planId: "300k", name: "300K", paying: 1, trials: 1, mrrCents: 900 },
    ]);
  });

  it("lists trials by first charge and puts failing payments before cancellations", () => {
    expect(trialsBySoonest(rows).map((r) => r.dueAt)).toEqual([at(2).toISOString(), at(10).toISOString()]);
    expect(atRisk(rows).map((r) => r.plan.kind)).toEqual(["failing", "failing", "cancelling"]);
  });

  it("writes dollars short", () => {
    expect(usd(1500)).toBe("$15");
    expect(usd(2417)).toBe("$24.17");
    expect(usd(1_234_500)).toBe("$12,345");
  });
});
