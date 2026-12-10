import { describe, expect, it } from "vitest";
import { resolveRange } from "../range";
import { alignSeries, loadComparison, parseCompare, rowChanges, rowChangeText } from "./compare";
import { MemoryStats, type StoredEvent } from "./memory";

const row = (key: string, visitors: number) => ({ key, visitors, pageviews: visitors * 2 });
const point = (t: string, visitors: number) => ({ t, visitors, pageviews: visitors });

describe("parseCompare", () => {
  it("turns on only for the known mode", () => {
    expect(parseCompare({ compare: "previous" })).toBe("previous");
    expect(parseCompare({ compare: "year" })).toBeNull();
    expect(parseCompare({})).toBeNull();
  });
});

describe("alignSeries", () => {
  it("pairs points by index and pads a shorter previous period with null", () => {
    const current = [point("a", 1), point("b", 2), point("c", 3)];
    expect(alignSeries(current, [point("x", 5), point("y", 6)])).toEqual([point("x", 5), point("y", 6), null]);
  });

  it("drops previous points past the current series", () => {
    expect(alignSeries([point("a", 1)], [point("x", 5), point("y", 6)])).toEqual([point("x", 5)]);
  });
});

describe("rowChanges", () => {
  it("gives each row its visitor change", () => {
    const c = rowChanges([row("/", 150), row("/pricing", 50), row("/blog", 10)], [row("/", 100), row("/pricing", 100), row("/blog", 10)]);
    expect(c.get("/")).toEqual({ kind: "change", percent: 50 });
    expect(c.get("/pricing")).toEqual({ kind: "change", percent: -50 });
    expect(c.get("/blog")).toEqual({ kind: "change", percent: 0 });
  });

  it("marks a row new when the previous rows were complete and lacked it", () => {
    const c = rowChanges([row("/launch", 30)], [row("/", 100)]);
    expect(c.get("/launch")).toEqual({ kind: "new" });
  });

  it("leaves a row unmarked when it may just have ranked below the previous cut", () => {
    const c = rowChanges([row("/launch", 30)], [row("/", 100), row("/a", 90)], 2);
    expect(c.has("/launch")).toBe(false);
  });

  it("treats a previous zero as new, never as an infinite change", () => {
    expect(rowChanges([row("/x", 4)], [row("/x", 0)]).get("/x")).toEqual({ kind: "new" });
  });

  it("marks nothing without previous rows", () => {
    expect(rowChanges([row("/", 1)], undefined).size).toBe(0);
  });
});

describe("rowChangeText", () => {
  it("says the change in words", () => {
    expect(rowChangeText({ kind: "change", percent: 12 })).toBe("Up 12% on the previous period");
    expect(rowChangeText({ kind: "change", percent: -3 })).toBe("Down 3% on the previous period");
    expect(rowChangeText({ kind: "change", percent: 0 })).toBe("Same as the previous period");
    expect(rowChangeText({ kind: "new" })).toMatch(/^New/);
  });
});

describe("loadComparison", () => {
  const now = new Date("2026-12-04T15:30:00Z");
  let n = 0;
  const ev = (ts: string, visitor: string, path: string): StoredEvent => ({
    event_id: `e${++n}`,
    site_id: "s1",
    ts,
    type: "pageview",
    name: "page_view",
    host: "example.com",
    path,
    referrer: "",
    utm: {},
    country: "",
    device: "",
    browser: "",
    os: "",
    visitor_id: visitor,
    props: "{}",
  });
  const stats = new MemoryStats([
    ev("2026-12-03T10:00:00Z", "a", "/"), // this week
    ev("2026-11-27T10:00:00Z", "b", "/"), // the week before
    ev("2026-11-27T11:00:00Z", "c", "/old"),
  ]);

  it("reads the previous period's series and rows, aligned with the current series", async () => {
    const range = resolveRange({ range: "7d" }, now);
    const current = await stats.series("s1", range, now);
    const c = await loadComparison(stats, "s1", range, ["page", "page"], now);
    expect(alignSeries(current, c.series)).toHaveLength(current.length);
    expect(c.series.reduce((sum, p) => sum + (p?.visitors ?? 0), 0)).toBe(2);
    expect(c.breakdowns.page?.map((r) => r.key).sort()).toEqual(["/", "/old"]);
    expect(c.range.end.getTime()).toBeLessThanOrEqual(range.start.getTime());
  });
});
