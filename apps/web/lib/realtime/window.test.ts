import { describe, expect, it } from "vitest";
import { clampLimit, fillMinutes, realtimeWindow, visitorLabel } from "./window";

const now = new Date("2026-12-04T10:30:20Z");

describe("realtime window", () => {
  it("covers the last 5 minutes and 30 whole minutes of history", () => {
    const w = realtimeWindow(now);
    expect(w.activeSince.toISOString()).toBe("2026-12-04T10:25:20.000Z");
    expect(w.historySince.toISOString()).toBe("2026-12-04T10:01:00.000Z");
  });

  it("zero-fills minutes and drops rows outside the grid", () => {
    const m = fillMinutes(now, [
      { t: "2026-12-04T10:30:00Z", visitors: 2, pageviews: 3 },
      { t: "2026-12-04T09:00:00Z", visitors: 9, pageviews: 9 },
    ]);
    expect(m).toHaveLength(30);
    expect(m.at(-1)).toEqual({ t: "2026-12-04T10:30:00.000Z", visitors: 2, pageviews: 3 });
    expect(m.reduce((a, b) => a + b.visitors, 0)).toBe(2);
  });

  it("clamps limits", () => {
    expect(clampLimit(undefined, 50, 200)).toBe(50);
    expect(clampLimit(Number.NaN, 50, 200)).toBe(50);
    expect(clampLimit(0, 50, 200)).toBe(1);
    expect(clampLimit(500, 50, 200)).toBe(200);
    expect(clampLimit(12.7, 50, 200)).toBe(12);
  });

  it("names visitors the way the Visitors page does", () => {
    expect(visitorLabel("0123456789abcdef")).toMatch(/^[A-Z][a-z]+ [A-Z][a-z]+$/);
    expect(visitorLabel("0123456789abcdef")).toBe(visitorLabel("0123456789abcdef"));
  });
});
