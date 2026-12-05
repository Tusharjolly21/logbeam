import { describe, expect, it } from "vitest";
import { activeTimesWindow, heatLevel, localWeekdayHour, toActiveTimes } from "./active-times";

describe("activeTimesWindow", () => {
  it("covers 28 local days ending today", () => {
    const w = activeTimesWindow(new Date("2026-12-04T15:30:00Z"), "UTC");
    expect(w).toMatchObject({ firstDay: "2026-11-07", lastDay: "2026-12-04" });
    expect(w.start.toISOString()).toBe("2026-11-07T00:00:00.000Z");
    expect(w.end.toISOString()).toBe("2026-12-05T00:00:00.000Z");
  });

  it("follows the local day in another zone", () => {
    // 20:00 UTC on Dec 4 is already Dec 5 in Kolkata (UTC+5:30).
    const w = activeTimesWindow(new Date("2026-12-04T20:00:00Z"), "Asia/Kolkata");
    expect(w).toMatchObject({ firstDay: "2026-11-08", lastDay: "2026-12-05", timeZone: "Asia/Kolkata" });
    expect(w.start.toISOString()).toBe("2026-11-07T18:30:00.000Z");
    expect(w.end.toISOString()).toBe("2026-12-05T18:30:00.000Z");
  });
});

describe("toActiveTimes", () => {
  const w = activeTimesWindow(new Date("2026-12-04T15:30:00Z"), "UTC");

  it("averages over the 4 occurrences of each weekday, counting quiet days as zero", () => {
    const t = toActiveTimes(w, [
      { weekday: 0, hour: 9, visitors: 10 },
      { weekday: 6, hour: 23, visitors: 3 },
    ]);
    expect(t.cells[0]![9]).toBe(2.5);
    expect(t.cells[6]![23]).toBe(0.8);
    expect(t.cells[0]![10]).toBeNull();
    expect(t.max).toBe(2.5);
    expect(t.cells).toHaveLength(7);
    expect(t.cells.every((c) => c.length === 24)).toBe(true);
  });

  it("ignores rows outside the grid", () => {
    const t = toActiveTimes(w, [
      { weekday: 7, hour: 0, visitors: 5 },
      { weekday: 0, hour: 24, visitors: 5 },
      { weekday: 0, hour: 0, visitors: 0 },
    ]);
    expect(t.max).toBe(0);
    expect(t.cells.flat().every((c) => c === null)).toBe(true);
  });
});

describe("localWeekdayHour", () => {
  it("reads weekday, hour and date in the zone", () => {
    expect(localWeekdayHour(new Date("2026-12-04T20:00:00Z"), "Asia/Kolkata")).toEqual({ weekday: 5, hour: 1, date: "2026-12-05" });
    expect(localWeekdayHour(new Date("2026-12-07T00:00:00Z"), "UTC")).toEqual({ weekday: 0, hour: 0, date: "2026-12-07" });
  });
});

describe("heatLevel", () => {
  it("is 0 without activity and 1-4 relative to the busiest cell", () => {
    expect(heatLevel(null, 10)).toBe(0);
    expect(heatLevel(0, 10)).toBe(0);
    expect(heatLevel(0.1, 10)).toBe(1);
    expect(heatLevel(5, 10)).toBe(2);
    expect(heatLevel(7.6, 10)).toBe(4);
    expect(heatLevel(10, 10)).toBe(4);
  });
});
