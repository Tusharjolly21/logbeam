import { describe, expect, it } from "vitest";
import { resolveRange } from "../range";
import { MemoryStats, type StoredEvent } from "./memory";
import { averageDepth, scrollReport } from "./scroll";

describe("scrollReport", () => {
  it("sums depths per page, counts deep reads, most measured first", () => {
    const r = scrollReport(
      [
        { path: "/b", depth: 40 },
        { path: "/a", depth: 80 },
        { path: "/b", depth: 90 },
        { path: "/c", depth: 75 },
      ],
      2,
    );
    expect(r.all).toEqual({ views: 4, total: 285, deep: 3 });
    expect(r.rows).toEqual([
      { key: "/b", views: 2, total: 130, deep: 1 },
      { key: "/a", views: 1, total: 80, deep: 1 },
    ]);
    expect(averageDepth(r.rows[0]!)).toBe(65);
    expect(averageDepth({ views: 0, total: 0 })).toBeNull();
  });
});

describe("MemoryStats scroll depth", () => {
  it("reads scroll events once each, and nothing else", async () => {
    const now = new Date("2026-12-04T15:30:00Z");
    const range = resolveRange({ range: "7d" }, now);
    const e = (id: string, path: string, depth: number, type = "scroll"): StoredEvent => ({
      event_id: id,
      site_id: "s1",
      ts: "2026-12-03T10:00:00Z",
      type,
      name: "scroll_depth",
      host: "example.com",
      path,
      referrer: "",
      utm: {},
      country: "",
      device: "",
      browser: "",
      os: "",
      visitor_id: "a",
      props: JSON.stringify({ depth }),
    });
    const stats = new MemoryStats([e("1", "/", 50), e("1", "/", 50), e("2", "/", 100), e("3", "/x", 10, "event")]);
    expect(await stats.scrollDepth("s1", range, 10)).toEqual({ all: { views: 2, total: 150, deep: 1 }, rows: [{ key: "/", views: 2, total: 150, deep: 1 }] });
    // Page views and sessions don't see them.
    expect((await stats.summary("s1", range)).pageviews).toBe(0);
  });
});
