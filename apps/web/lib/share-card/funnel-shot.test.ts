import { describe, expect, it } from "vitest";
import type { FunnelReport } from "../funnels/report";
import { funnelShot, type FunnelShotInput } from "./funnel-shot";

const site = { name: "nexus-ui.com", domain: "nexus-ui.com" };
const at = new Date("2026-12-01T00:00:00Z");
const step = (name: string, visitors: number, first: number, dropped: number) => ({ name, kind: "page" as const, match: `/${name}`, visitors, ofFirst: first > 0 ? visitors / first : null, dropped });
const REPORT: FunnelReport = {
  funnel: { id: "f1", siteId: "s1", name: "Pricing to paid", steps: [], windowDays: 7, createdAt: at },
  steps: [step("Pricing", 1000, 1000, 0), step("Signup", 400, 1000, 600), step("Paid", 120, 1000, 280)],
  conversion: 0.12,
  avgCompletionMs: 2 * 86_400_000,
};

function input(over: Partial<FunnelShotInput> = {}): FunnelShotInput {
  return { options: { hideNumbers: false }, site, rangeLabel: "Last 30 days", report: REPORT, ...over };
}

describe("funnelShot", () => {
  it("says how many got from the first step to the last, and how long it took", () => {
    const shot = funnelShot(input());
    expect(shot.headline).toBe("12% went from Pricing to Paid");
    expect(shot.sub).toMatch(/^1,000 started, 120 finished · .+ to finish on average$/);
    expect(shot.section).toEqual({ title: "Funnels", tab: "Pricing to paid", icon: "funnel" });
  });

  it("lists the steps with the share of starters still there", () => {
    const shot = funnelShot(input());
    expect(shot.rows.map((r) => [r.label, r.value, r.share, r.bar])).toEqual([
      ["Pricing", "1,000", "100%", 1],
      ["Signup", "400", "40%", 0.4],
      ["Paid", "120", "12%", 0.12],
    ]);
  });

  it("draws narrowing columns with the drop from the step before", () => {
    const shot = funnelShot(input());
    if (shot.hero.kind !== "funnel") throw new Error("expected the funnel");
    expect(shot.hero.steps.map((s) => [s.name, s.kept, s.drop])).toEqual([
      ["Pricing", 1, null],
      ["Signup", 0.4, "−60%"],
      ["Paid", 0.12, "−70%"],
    ]);
  });

  it("never says how many people when numbers are hidden", () => {
    const shot = funnelShot(input({ options: { hideNumbers: true } }));
    expect(shot.sub).toMatch(/to finish on average$/);
    expect(JSON.stringify(shot)).not.toMatch(/1,000|\b400\b|\b120\b/);
  });

  it("says so when nobody started", () => {
    const empty: FunnelReport = { ...REPORT, steps: [step("Pricing", 0, 0, 0), step("Paid", 0, 0, 0)], conversion: null, avgCompletionMs: null };
    expect(funnelShot(input({ report: empty })).headline).toBe("No one started Pricing to paid in 30 days");
  });
});
