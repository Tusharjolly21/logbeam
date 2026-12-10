import { describe, expect, it } from "vitest";
import { inPicked, monthGrid, monthTitle, pickDay, pickedLabel, shiftMonth } from "./calendar";

describe("monthGrid", () => {
  it("lays December 2026 out in Monday-first weeks, padded with the neighbouring months", () => {
    const weeks = monthGrid(2026, 12);
    expect(weeks).toHaveLength(5);
    // Dec 1 2026 is a Tuesday, so Monday Nov 30 leads.
    expect(weeks[0]![0]).toEqual({ iso: "2026-11-30", day: 30, inMonth: false });
    expect(weeks[0]![1]).toEqual({ iso: "2026-12-01", day: 1, inMonth: true });
    expect(weeks[4]![6]).toEqual({ iso: "2027-01-03", day: 3, inMonth: false });
    expect(weeks.every((w) => w.length === 7)).toBe(true);
  });

  it("handles a leap February and steps across years", () => {
    expect(monthGrid(2028, 2).flat().filter((d) => d.inMonth)).toHaveLength(29);
    expect(shiftMonth(2026, 12, 1)).toEqual({ year: 2027, month: 1 });
    expect(shiftMonth(2026, 1, -1)).toEqual({ year: 2025, month: 12 });
    expect(monthTitle(2026, 12)).toBe("December 2026");
  });
});

describe("pickDay", () => {
  it("starts on the first click and ends on the second", () => {
    let s = pickDay({ from: "2026-12-01", to: "2026-12-10" }, "2026-12-03");
    expect(s).toEqual({ from: "2026-12-03", to: null });
    s = pickDay(s, "2026-12-08");
    expect(s).toEqual({ from: "2026-12-03", to: "2026-12-08" });
  });

  it("moves the start when the second click is earlier, and allows a single day", () => {
    expect(pickDay({ from: "2026-12-05", to: null }, "2026-12-02")).toEqual({ from: "2026-12-02", to: null });
    expect(pickDay({ from: "2026-12-05", to: null }, "2026-12-05")).toEqual({ from: "2026-12-05", to: "2026-12-05" });
  });

  it("previews up to the hovered day while picking", () => {
    const s = { from: "2026-12-03", to: null };
    expect(inPicked(s, "2026-12-05", "2026-12-06")).toBe(true);
    expect(inPicked(s, "2026-12-07", "2026-12-06")).toBe(false);
    expect(inPicked(s, "2026-12-03", null)).toBe(true);
    expect(inPicked(s, "2026-12-02", "2026-12-01")).toBe(false);
  });

  it("labels the range plainly", () => {
    expect(pickedLabel({ from: "2026-12-01", to: "2026-12-10" })).toBe("Dec 1 – Dec 10");
    expect(pickedLabel({ from: "2025-12-20", to: "2026-01-05" })).toBe("Dec 20, 2025 – Jan 5, 2026");
    expect(pickedLabel({ from: "2026-12-04", to: "2026-12-04" })).toBe("Dec 4");
    expect(pickedLabel({ from: "2026-12-04", to: null })).toBe("Dec 4 – …");
  });
});
