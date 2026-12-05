import { describe, expect, it } from "vitest";
import { areaPath, smoothPath } from "./chart";

/** Numbers of one "C" segment: x1,y1,x2,y2,x,y. */
function segments(path: string): number[][] {
  return path
    .split("C")
    .slice(1)
    .map((s) => s.split(",").map(Number));
}

describe("smoothPath", () => {
  it("is empty without points and a bare move for one point", () => {
    expect(smoothPath([])).toBe("");
    expect(smoothPath([{ x: 5, y: 7 }])).toBe("M5.0,7.0");
  });

  it("draws a straight line for two points", () => {
    expect(
      smoothPath([
        { x: 0, y: 10 },
        { x: 10, y: 0 },
      ]),
    ).toBe("M0.0,10.0L10.0,0.0");
  });

  it("passes through every point", () => {
    const pts = [
      { x: 0, y: 50 },
      { x: 10, y: 20 },
      { x: 20, y: 35 },
      { x: 30, y: 5 },
    ];
    const segs = segments(smoothPath(pts));
    expect(segs).toHaveLength(3);
    segs.forEach((s, i) => {
      expect(s[4]).toBe(pts[i + 1]!.x);
      expect(s[5]).toBe(pts[i + 1]!.y);
    });
  });

  it("does not overshoot a peak or a valley", () => {
    const pts = [
      { x: 0, y: 40 },
      { x: 10, y: 10 },
      { x: 20, y: 40 },
      { x: 30, y: 40 },
      { x: 40, y: 0 },
    ];
    const ys = segments(smoothPath(pts)).flatMap((s) => [s[1]!, s[3]!]);
    expect(Math.min(...ys)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...ys)).toBeLessThanOrEqual(40);
  });

  it("keeps flat stretches flat", () => {
    const segs = segments(
      smoothPath([
        { x: 0, y: 30 },
        { x: 10, y: 30 },
        { x: 20, y: 30 },
      ]),
    );
    for (const s of segs) expect([s[1], s[3], s[5]]).toEqual([30, 30, 30]);
  });
});

describe("areaPath", () => {
  it("closes the line down to the baseline", () => {
    const pts = [
      { x: 0, y: 10 },
      { x: 10, y: 5 },
    ];
    expect(areaPath(smoothPath(pts), pts, 20)).toBe("M0.0,10.0L10.0,5.0L10.0,20.0L0.0,20.0Z");
    expect(areaPath("", [], 20)).toBe("");
  });
});
