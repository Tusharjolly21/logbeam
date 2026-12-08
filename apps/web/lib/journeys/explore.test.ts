import { describe, expect, it } from "vitest";
import { resolveRange } from "../range";
import { nextSteps, topPaths, type PathStats } from "../stats/paths";
import { formatExplorePath, loadJourneys, parseAnchor, parseExplorePath, parsePathLength } from "./explore";

const paths = [
  ["/", "/pricing", "/signup"],
  ["/", "/pricing"],
  ["/", "/blog", "/pricing", "/signup"],
  ["/blog"],
];
const stats: PathStats = {
  nextSteps: async (_s, _r, prefix, anchor, limit) => nextSteps(paths, prefix, anchor, limit),
  topPaths: async (_s, _r, steps, limit) => topPaths(paths, steps, limit),
};
const range = resolveRange({ range: "7d" }, new Date("2026-12-04T15:30:00Z"));

describe("explorer URL state", () => {
  it("reads a JSON list of page paths and refuses anything else", () => {
    expect(parseExplorePath(formatExplorePath(["/", "/pricing"])!)).toEqual(["/", "/pricing"]);
    expect(formatExplorePath([])).toBeNull();
    expect(parseExplorePath(undefined)).toEqual([]);
    expect(parseExplorePath("not json")).toEqual([]);
    expect(parseExplorePath('{"a":1}')).toEqual([]);
    expect(parseExplorePath('["pricing"]')).toEqual([]);
    expect(parseExplorePath(JSON.stringify(Array(7).fill("/")))).toEqual([]);
    expect(parseExplorePath(JSON.stringify([`/${"a".repeat(600)}`]))).toEqual([]);
  });

  it("defaults the anchor and the path length", () => {
    expect(parseAnchor("any")).toBe("any");
    expect(parseAnchor("x")).toBe("entry");
    expect(parsePathLength("3")).toBe(3);
    expect(parsePathLength("9")).toBe(4);
    expect(parsePathLength(undefined)).toBe(4);
  });
});

describe("loadJourneys", () => {
  it("opens one column per picked page, with exits and the pick marked", async () => {
    const report = await loadJourneys(stats, "s1", range, { path: ["/", "/pricing"], anchor: "entry", length: 3 });
    expect(report.columns).toHaveLength(3);
    expect(report.columns[0]).toEqual({
      prefix: [],
      total: 4,
      rows: [
        { key: "/", sessions: 3, selected: true },
        { key: "/blog", sessions: 1, selected: false },
      ],
      exits: null,
      others: 0,
    });
    expect(report.columns[1]).toMatchObject({ prefix: ["/"], total: 3, exits: 0, others: 0 });
    expect(report.columns[1]!.rows.map((r) => [r.key, r.selected])).toEqual([
      ["/pricing", true],
      ["/blog", false],
    ]);
    expect(report.columns[2]).toEqual({ prefix: ["/", "/pricing"], total: 2, rows: [{ key: "/signup", sessions: 1, selected: false }], exits: 1, others: 0 });
    expect(report.top).toMatchObject({ total: 3, length: 3 });
    // Ties fall to the path, so "/blog" comes before "/pricing".
    expect(report.top.rows[0]).toEqual({ path: ["/", "/blog", "/pricing"], sessions: 1 });
  });

  it("stops at a page no session followed", async () => {
    const report = await loadJourneys(stats, "s1", range, { path: ["/", "/nowhere", "/x"], anchor: "entry", length: 4 });
    expect(report.columns).toHaveLength(2);
  });

  it("starts anywhere in any mode", async () => {
    const report = await loadJourneys(stats, "s1", range, { path: ["/pricing"], anchor: "any", length: 4 });
    expect(report.columns[0]!.rows.find((r) => r.selected)).toEqual({ key: "/pricing", sessions: 3, selected: true });
    expect(report.columns[1]).toMatchObject({ total: 3, exits: 1, rows: [{ key: "/signup", sessions: 2 }] });
  });
});
