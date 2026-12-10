import { describe, expect, it } from "vitest";
import type { GoalReportRow, GoalsReport } from "../goals/report";
import { GOAL_RINGS, goalsShot, type GoalsShotInput } from "./goals-shot";

const site = { name: "nexus-ui.com", domain: "nexus-ui.com" };
const at = new Date("2026-12-01T00:00:00Z");
const goal = (id: string, name: string, visitors: number, total = 1000): GoalReportRow => ({ id, siteId: "s1", name, kind: "event", match: id, createdAt: at, visitors, conversions: visitors, rate: total > 0 ? visitors / total : null });
const REPORT: GoalsReport = { totalVisitors: 1000, rows: [goal("a", "Visit pricing", 80), goal("b", "Signup", 120), goal("c", "Read docs", 300), goal("d", "Book demo", 0)] };

function input(over: Partial<GoalsShotInput> = {}): GoalsShotInput {
  return { options: { hideNumbers: false }, site, rangeLabel: "Last 30 days", report: REPORT, ...over };
}

describe("goalsShot", () => {
  it("leads with the goal most visitors reached, never calling it a conversion", () => {
    const shot = goalsShot(input());
    expect(shot.headline).toBe("30% of visitors reached Read docs");
    expect(shot.sub).toBe("300 people in 30 days, out of 1,000 visitors");
    expect(shot.section).toEqual({ title: "Goals", tab: null, icon: "target" });
    expect(JSON.stringify(shot)).not.toMatch(/conver/i);
  });

  it("lists every goal by visitors, with the share of all visitors who reached it", () => {
    const shot = goalsShot(input());
    expect(shot.rows.map((r) => [r.label, r.value, r.share])).toEqual([
      ["Read docs", "300", "30%"],
      ["Signup", "120", "12%"],
      ["Visit pricing", "80", "8.0%"],
      ["Book demo", "0", "0%"],
    ]);
    expect(shot.rows[1]!.bar).toBeCloseTo(0.4);
  });

  it("draws the busiest goals as rings filled by their share", () => {
    const shot = goalsShot(input());
    expect(shot.hero).toEqual({
      kind: "rings",
      goals: [
        { name: "Read docs", rate: 0.3, share: "30%" },
        { name: "Signup", rate: 0.12, share: "12%" },
        { name: "Visit pricing", rate: 0.08, share: "8.0%" },
      ],
    });
    if (shot.hero.kind === "rings") expect(shot.hero.goals).toHaveLength(GOAL_RINGS);
  });

  it("keeps the shares and drops every count when numbers are hidden", () => {
    const shot = goalsShot(input({ options: { hideNumbers: true } }));
    expect(shot.sub).toBe("Across 4 goals in the last 30 days");
    expect(shot.rows.every((r) => r.value === null)).toBe(true);
    expect(JSON.stringify(shot)).not.toMatch(/1,000|\b300\b/);
  });

  it("says so when there are no goals, or none was reached", () => {
    expect(goalsShot(input({ report: { totalVisitors: 10, rows: [] } })).headline).toBe("No goals yet");
    expect(goalsShot(input({ report: { totalVisitors: 10, rows: [goal("a", "Signup", 0, 10)] } }))).toMatchObject({ headline: "No goals reached in 30 days", sub: "1 goal tracked on nexus-ui.com" });
  });
});
