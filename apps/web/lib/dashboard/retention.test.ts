import { describe, expect, it } from "vitest";
import { cellStrength, dayLabel, parseRetentionWeeks, retentionView, weekSpan } from "./retention";

describe("retentionView", () => {
  const cohorts = [
    { week: "2026-11-16", visitors: 10, returned: [4, 2] },
    { week: "2026-11-23", visitors: 20, returned: [2] },
    { week: "2026-11-30", visitors: 5, returned: [] },
  ];

  it("marks the current week and finds where each cell sits in time", () => {
    const view = retentionView(cohorts);
    expect(view.columns).toBe(2);
    expect(view.rows[0]!.cells).toEqual([
      { k: 1, week: "2026-11-23", returned: 4, rate: 0.4, inProgress: false },
      { k: 2, week: "2026-11-30", returned: 2, rate: 0.2, inProgress: true },
    ]);
    expect(view.rows[1]!.cells).toEqual([{ k: 1, week: "2026-11-30", returned: 2, rate: 0.1, inProgress: true }]);
    expect(view.maxRate).toBe(0.4);
    expect(view.newVisitors).toBe(35);
  });

  it("headline numbers leave out the week still running", () => {
    const view = retentionView(cohorts);
    // Only the first cohort has finished its week 1; nobody has finished week 4.
    expect(view.week1).toBe(0.4);
    expect(view.week4).toBeNull();
    // The grid's own average row does include it: (4 + 2) / (10 + 20).
    expect(view.average[0]).toBeCloseTo(0.2);
  });

  it("an empty window has no columns and no rates", () => {
    const view = retentionView([{ week: "2026-11-30", visitors: 0, returned: [] }]);
    expect(view).toMatchObject({ columns: 0, newVisitors: 0, week1: null, week4: null, maxRate: 0 });
  });
});

describe("helpers", () => {
  it("reads only the offered week counts", () => {
    expect(parseRetentionWeeks("8")).toBe(8);
    expect(parseRetentionWeeks("26")).toBe(26);
    expect(parseRetentionWeeks("9")).toBe(12);
    expect(parseRetentionWeeks(undefined)).toBe(12);
  });

  it("labels days and weeks in plain words", () => {
    expect(dayLabel("2026-11-30")).toBe("Nov 30");
    expect(weekSpan("2026-11-30")).toBe("Nov 30 – Dec 6");
  });

  it("shades nothing for zero and full for the highest rate", () => {
    expect(cellStrength(0, 0.4)).toBe(0);
    expect(cellStrength(null, 0.4)).toBe(0);
    expect(cellStrength(0.4, 0.4)).toBeCloseTo(0.9);
    expect(cellStrength(0.01, 0.4)).toBeGreaterThan(0.12);
  });
});
