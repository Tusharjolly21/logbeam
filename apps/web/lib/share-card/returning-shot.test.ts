import { describe, expect, it } from "vitest";
import { retentionView } from "../dashboard/retention";
import { GRID_COHORTS, returningShot, type ReturningShotInput } from "./returning-shot";

const site = { name: "nexus-ui.com", domain: "nexus-ui.com" };
const monday = (i: number) => new Date(Date.UTC(2026, 8, 7) + i * 7 * 86_400_000).toISOString().slice(0, 10);
// 12 weekly cohorts of 100, a quarter back the next week and fewer after; the newest week is still running.
const cohorts = Array.from({ length: 12 }, (_, i) => ({ week: monday(i), visitors: 100, returned: Array.from({ length: 11 - i }, (_, k) => Math.max(5, 25 - k * 4)) }));

function input(over: Partial<ReturningShotInput> = {}): ReturningShotInput {
  return { options: { hideNumbers: false }, site, weeks: 12, view: retentionView(cohorts), ...over };
}

describe("returningShot", () => {
  it("leads with how many new visitors come back the next week", () => {
    const shot = returningShot(input());
    expect(shot.headline).toBe("25% of new visitors come back the next week");
    expect(shot.sub).toBe("1,200 new visitors in the last 12 weeks · 13% still visit 4 weeks later");
    expect(shot.range).toBe("Last 12 weeks");
    expect(shot.section).toEqual({ title: "Returning visitors", tab: null, icon: "return" });
  });

  it("lists the share still coming each week after, without counts, agreeing with the headline", () => {
    const shot = returningShot(input());
    const view = retentionView(cohorts);
    expect(shot.rows[0]!.share).toBe(`${Math.round(view.week1! * 100)}%`);
    expect(shot.rows[3]!.share).toBe(`${Math.round(view.week4! * 100)}%`);
    expect(shot.rows[0]).toMatchObject({ label: "The next week", value: null, bar: 1 });
    expect(shot.rows[1]!.label).toBe("2 weeks later");
    expect(shot.rows.length).toBeLessThanOrEqual(6);
  });

  it("draws the newest weeks of the grid, the running week marked", () => {
    const shot = returningShot(input());
    if (shot.hero.kind !== "grid") throw new Error("expected the grid");
    expect(shot.hero.rows).toHaveLength(GRID_COHORTS);
    expect(shot.hero.rows.at(-1)!.cells).toEqual([]);
    expect(shot.hero.rows.at(-2)!.cells.at(-1)!.running).toBe(true);
  });

  it("leaves out how many new visitors there were when numbers are hidden", () => {
    const shot = returningShot(input({ options: { hideNumbers: true } }));
    expect(shot.sub).toBe("13% still visit 4 weeks later");
    expect(JSON.stringify(shot)).not.toMatch(/1,200/);
  });

  it("waits when nobody new was remembered", () => {
    expect(returningShot(input({ view: retentionView([]) })).headline).toBe("Waiting for returning visitors");
  });
});
