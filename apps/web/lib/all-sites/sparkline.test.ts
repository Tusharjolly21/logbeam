import { describe, expect, it } from "vitest";
import { dashboardHome } from "./home";
import { sparklinePaths } from "./sparkline";

/** Every number in a path, as [x, y] pairs. */
const coords = (d: string) => {
  const nums = (d.match(/-?\d+(\.\d+)?/g) ?? []).map(Number);
  const out: [number, number][] = [];
  for (let i = 0; i + 1 < nums.length; i += 2) out.push([nums[i]!, nums[i + 1]!]);
  return out;
};

describe("sparklinePaths", () => {
  it("draws nothing for no data", () => {
    expect(sparklinePaths([], 100, 30)).toEqual({ line: "", area: "" });
  });

  it("puts the peak at the top and zero at the bottom, inside the padding", () => {
    const { line } = sparklinePaths([0, 10, 5], 100, 30, 2);
    const pts = coords(line);
    const ys = pts.map(([, y]) => y);
    expect(Math.min(...ys)).toBe(2);
    expect(Math.max(...ys)).toBe(28);
    expect(pts[0]).toEqual([2, 28]);
    expect(pts.at(-1)![0]).toBe(98);
  });

  it("starts the scale at zero, so a steady site stays high", () => {
    const ys = coords(sparklinePaths([90, 100], 100, 30, 2).line).map(([, y]) => y);
    expect(Math.max(...ys)).toBeLessThan(6);
  });

  it("draws all zeros flat along the bottom and closes the area at the bottom edge", () => {
    const { line, area } = sparklinePaths([0, 0, 0], 100, 30, 2);
    expect(new Set(coords(line).map(([, y]) => y))).toEqual(new Set([28]));
    expect(area.startsWith(line)).toBe(true);
    expect(area.endsWith("L2.0,30.0Z")).toBe(true);
  });

  it("centres a single point", () => {
    expect(coords(sparklinePaths([3], 100, 30).line)[0]![0]).toBe(50);
  });
});

describe("dashboardHome", () => {
  it("sends to add a site, to the only site, or to All websites", () => {
    expect(dashboardHome([])).toEqual({ kind: "add-site" });
    expect(dashboardHome([{ id: "s1" }])).toEqual({ kind: "site", siteId: "s1" });
    expect(dashboardHome([{ id: "s1" }, { id: "s2" }])).toEqual({ kind: "all-sites" });
  });
});
