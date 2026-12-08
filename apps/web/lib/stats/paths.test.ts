import { describe, expect, it } from "vitest";
import { resolveRange } from "../range";
import { MemoryStats, type StoredEvent } from "./memory";
import { collapseRepeats, comparePaths, nextSteps, PATH_EXIT, prefixAt, topPaths } from "./paths";

describe("path helpers", () => {
  it("collapses repeats in a row only", () => {
    expect(collapseRepeats(["/", "/", "/a", "/", "/a", "/a"])).toEqual(["/", "/a", "/", "/a"]);
    expect(collapseRepeats([])).toEqual([]);
  });

  it("orders paths element by element, shorter first on a shared prefix", () => {
    expect(comparePaths(["/a"], ["/b"])).toBeLessThan(0);
    expect(comparePaths(["/a"], ["/a", "/b"])).toBeLessThan(0);
    expect(comparePaths(["/a", "/c"], ["/a", "/b"])).toBeGreaterThan(0);
    expect(comparePaths(["/a"], ["/a"])).toBe(0);
  });

  it("finds a prefix at the entry or at the first visit of its first page", () => {
    const seq = ["/", "/blog", "/pricing", "/blog", "/signup"];
    expect(prefixAt(seq, [], "entry")).toBe(0);
    expect(prefixAt(seq, ["/", "/blog"], "entry")).toBe(0);
    expect(prefixAt(seq, ["/blog"], "entry")).toBe(-1);
    expect(prefixAt(seq, ["/blog", "/pricing"], "any")).toBe(1);
    // Anchored at the first /blog, so the later /blog → /signup doesn't count.
    expect(prefixAt(seq, ["/blog", "/signup"], "any")).toBe(-1);
    expect(prefixAt(seq, ["/signup", "/x"], "any")).toBe(-1);
  });
});

describe("nextSteps and topPaths", () => {
  const paths = [
    ["/", "/pricing", "/signup"],
    ["/", "/pricing"],
    ["/", "/blog", "/pricing", "/signup"],
    ["/blog"],
    [],
  ];

  it("lists entry pages, or every page by the sessions that saw it", () => {
    expect(nextSteps(paths, [], "entry", 10)).toEqual({ total: 4, rows: [{ key: "/", sessions: 3 }, { key: "/blog", sessions: 1 }] });
    expect(nextSteps(paths, [], "any", 10)).toEqual({
      total: 4,
      rows: [
        { key: "/", sessions: 3 },
        { key: "/pricing", sessions: 3 },
        { key: "/blog", sessions: 2 },
        { key: "/signup", sessions: 2 },
      ],
    });
  });

  it("follows a prefix, with sessions that ended there as the exit row", () => {
    expect(nextSteps(paths, ["/", "/pricing"], "entry", 10)).toEqual({ total: 2, rows: [{ key: PATH_EXIT, sessions: 1 }, { key: "/signup", sessions: 1 }] });
    expect(nextSteps(paths, ["/pricing"], "any", 10)).toEqual({ total: 3, rows: [{ key: "/signup", sessions: 2 }, { key: PATH_EXIT, sessions: 1 }] });
    expect(nextSteps(paths, ["/pricing"], "entry", 10)).toEqual({ total: 0, rows: [] });
    expect(nextSteps(paths, [], "any", 1).rows).toHaveLength(1);
  });

  it("ranks the most common paths cut to a number of steps", () => {
    // Single page sessions are left out: they are the entry pages.
    expect(topPaths(paths, 2, 10)).toEqual({
      total: 3,
      rows: [
        { path: ["/", "/pricing"], sessions: 2 },
        { path: ["/", "/blog"], sessions: 1 },
      ],
    });
  });
});

describe("MemoryStats journeys", () => {
  let n = 0;
  const e = (visitor: string, ts: string, path: string, extra: Partial<StoredEvent> = {}): StoredEvent => ({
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
    ...extra,
  });
  const now = new Date("2026-12-04T15:30:00Z");
  const range = resolveRange({ range: "7d" }, now);
  const stats = new MemoryStats([
    e("a", "2026-12-03T10:00:00Z", "/"),
    e("a", "2026-12-03T10:01:00Z", "/pricing"),
    e("a", "2026-12-03T10:01:30Z", "/pricing"), // reload: one step
    e("a", "2026-12-03T10:02:00Z", "/signup", { type: "event", name: "signup" }), // events are not steps
    e("a", "2026-12-03T10:03:00Z", "/signup"),
    // An hour later: a new session.
    e("a", "2026-12-03T11:30:00Z", "/blog"),
    e("b", "2026-12-03T09:00:00Z", "/"),
    e("b", "2026-12-03T09:05:00Z", "/pricing"),
    // Only an event: no path.
    e("c", "2026-12-03T09:00:00Z", "/", { type: "event", name: "ping" }),
  ]);

  it("builds paths from sessions' page views", async () => {
    expect(await stats.topPaths("s1", range, 5, 10)).toEqual({
      total: 2,
      rows: [
        { path: ["/", "/pricing"], sessions: 1 },
        { path: ["/", "/pricing", "/signup"], sessions: 1 },
      ],
    });
    expect(await stats.nextSteps("s1", range, ["/", "/pricing"], "entry", 10)).toEqual({
      total: 2,
      rows: [
        { key: PATH_EXIT, sessions: 1 },
        { key: "/signup", sessions: 1 },
      ],
    });
  });
});
