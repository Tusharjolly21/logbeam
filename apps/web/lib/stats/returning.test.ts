import { describe, expect, it } from "vitest";
import { resolveRange } from "../range";
import { parseFilters, filterParam, isFilterParam, VISITOR, type Filter } from "./filters";
import { MemoryStats, type StoredEvent } from "./memory";
import { averageReturn, buildCohorts, cohortRate, isDailyId, mondayOf, retentionWindow, returningShare, visitKind } from "./returning";

const DAILY = "0123456789abcdef0123456789abcdef";
let n = 0;
const ev = (ts: string, visitor: string, extra: Partial<StoredEvent> = {}): StoredEvent => ({
  event_id: `r-${++n}`,
  site_id: "s1",
  ts,
  type: "pageview",
  name: "page_view",
  host: "example.com",
  path: "/",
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

describe("visit kinds", () => {
  it("knows Private mode's daily ids and nothing else", () => {
    expect(isDailyId(DAILY)).toBe(true);
    expect(isDailyId("4f9c2d1e-8a7b-4c3d-9e2f-1a2b3c4d5e6f")).toBe(false);
    expect(isDailyId(DAILY.toUpperCase())).toBe(false);
    expect(isDailyId(`${DAILY}0`)).toBe(false);
  });

  it("a remembered visitor is new on their first day and returning after it; a daily id is unknown", () => {
    expect(visitKind("p1", "2026-12-04", "2026-12-04")).toBe("new");
    expect(visitKind("p1", "2026-12-04", "2026-11-30")).toBe("returning");
    expect(visitKind(DAILY, "2026-12-04", "2026-11-30")).toBe("unknown");
  });

  it("returning share is of the known visits only", () => {
    expect(returningShare({ new: 3, returning: 1, unknown: 100 })).toBe(25);
    expect(returningShare({ new: 0, returning: 0, unknown: 7 })).toBeNull();
  });
});

describe("weeks", () => {
  it("finds the Monday of any day, across months and years", () => {
    expect(mondayOf("2026-12-10")).toBe("2026-12-07");
    expect(mondayOf("2026-12-07")).toBe("2026-12-07");
    expect(mondayOf("2026-12-06")).toBe("2026-11-30");
    expect(mondayOf("2027-01-02")).toBe("2026-12-28");
  });

  it("the window ends with the week now is in, in the site's zone", () => {
    // Sunday 20:00 in UTC is already Monday in Tokyo.
    const now = new Date("2026-12-06T20:00:00Z");
    expect(retentionWindow(now, "UTC", 3).weeks).toEqual(["2026-11-16", "2026-11-23", "2026-11-30"]);
    const tokyo = retentionWindow(now, "Asia/Tokyo", 2);
    expect(tokyo.weeks).toEqual(["2026-11-30", "2026-12-07"]);
    expect(tokyo.start.toISOString()).toBe("2026-11-29T15:00:00.000Z");
  });

  it("builds the grid from counts and ignores counts outside it", () => {
    const weeks = ["2026-11-16", "2026-11-23", "2026-11-30"];
    const cohorts = buildCohorts(weeks, [
      { firstWeek: "2026-11-16", week: "2026-11-16", visitors: 10 },
      { firstWeek: "2026-11-16", week: "2026-11-23", visitors: 4 },
      { firstWeek: "2026-11-16", week: "2026-11-30", visitors: 2 },
      { firstWeek: "2026-11-23", week: "2026-11-23", visitors: 5 },
      { firstWeek: "2026-11-09", week: "2026-11-23", visitors: 9 },
    ]);
    expect(cohorts).toEqual([
      { week: "2026-11-16", visitors: 10, returned: [4, 2] },
      { week: "2026-11-23", visitors: 5, returned: [0] },
      { week: "2026-11-30", visitors: 0, returned: [] },
    ]);
    expect(cohortRate(cohorts[0]!, 4)).toBe(40);
    expect(cohortRate(cohorts[2]!, 0)).toBeNull();
    // Week 1: (4 + 0) / (10 + 5); week 2: only the first cohort has reached it.
    expect(averageReturn(cohorts)).toEqual([(4 / 15) * 100, 20]);
  });
});

describe("visitor filter", () => {
  it("reads only the known kinds, with is and is not", () => {
    expect(parseFilters({ f_visitor: "returning", fn_visitor: "new" })).toEqual([
      { dimension: VISITOR, op: "is", value: "returning" },
      { dimension: VISITOR, op: "is_not", value: "new" },
    ]);
    expect(parseFilters({ f_visitor: "old", fc_visitor: "new" })).toEqual([]);
    expect(filterParam(VISITOR, "is")).toBe("f_visitor");
    expect(isFilterParam("fn_visitor")).toBe(true);
  });
});

describe("MemoryStats new and returning", () => {
  const now = new Date("2026-12-10T12:00:00Z");
  const events = [
    // p1 first came weeks ago, then again this week: returning.
    ev("2026-11-12T10:00:00Z", "p1"),
    ev("2026-12-08T10:00:00Z", "p1", { path: "/pricing" }),
    ev("2026-12-09T10:00:00Z", "p1"),
    // p2 is new on Dec 8 (two page views, one visit) and returning on Dec 9.
    ev("2026-12-08T11:00:00Z", "p2"),
    ev("2026-12-08T11:05:00Z", "p2", { path: "/pricing" }),
    ev("2026-12-09T09:00:00Z", "p2"),
    // p3 is new; its custom event the day before does not make it returning.
    ev("2026-12-08T08:00:00Z", "p3", { type: "event", name: "signup" }),
    ev("2026-12-09T08:00:00Z", "p3"),
    // A daily id: unknown, whatever happened before.
    ev("2026-12-08T12:00:00Z", DAILY),
    // Another site never counts.
    ev("2026-12-01T12:00:00Z", "p3", { site_id: "other" }),
  ];
  const stats = new MemoryStats(events);
  const range = resolveRange({ range: "7d" }, now);

  it("splits visits so they add up to Visitors", async () => {
    const split = await stats.returningSplit("s1", range);
    expect(split).toEqual({ new: 2, returning: 3, unknown: 1 });
    const summary = await stats.summary("s1", range);
    expect(split.new + split.returning + split.unknown).toBe(summary.visitors);
  });

  it("filters whole visits by kind, and other filters narrow the split", async () => {
    const returning: Filter[] = [{ dimension: VISITOR, value: "returning" }];
    expect(await stats.summary("s1", range, returning)).toEqual({ pageviews: 3, visitors: 3 });
    const notNew: Filter[] = [{ dimension: VISITOR, op: "is_not", value: "new" }];
    expect((await stats.summary("s1", range, notNew)).visitors).toBe(4);
    const pricing: Filter[] = [{ dimension: "page", value: "/pricing" }];
    expect(await stats.returningSplit("s1", range, pricing)).toEqual({ new: 1, returning: 1, unknown: 0 });
  });

  it("weekly cohorts count first visits ever, not first in the window", async () => {
    const cohorts = await stats.weeklyRetention("s1", 2, now, "UTC");
    // p1 started on Nov 12, before the window: in no cohort. p2 and p3 started in the week of Dec 7.
    expect(cohorts).toEqual([
      { week: "2026-11-30", visitors: 0, returned: [0] },
      { week: "2026-12-07", visitors: 2, returned: [] },
    ]);
    const longer = await stats.weeklyRetention("s1", 5, now, "UTC");
    expect(longer[0]).toEqual({ week: "2026-11-09", visitors: 1, returned: [0, 0, 0, 1] });
  });
});
