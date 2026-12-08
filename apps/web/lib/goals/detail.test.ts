import { describe, expect, it } from "vitest";
import { resolveRange } from "../range";
import { MemoryStats, type StoredEvent } from "../stats/memory";
import { fillGoalSeries } from "../stats/series";
import { conversionRate, loadGoalPage } from "./detail";
import type { Goal } from "./types";

let n = 0;
const e = (visitor: string, path: string, extra: Partial<StoredEvent> = {}): StoredEvent => ({
  event_id: `e${++n}`,
  site_id: "s1",
  ts: "2026-12-03T10:00:00Z",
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

const signup = (visitor: string, extra: Partial<StoredEvent> = {}) => e(visitor, "/pricing", { type: "event", name: "signup", ...extra });

describe("conversionRate", () => {
  it("divides, caps at 100% and is unknown without a base", () => {
    expect(conversionRate(1, 4)).toBe(0.25);
    expect(conversionRate(3, 2)).toBe(1);
    expect(conversionRate(1, 0)).toBeNull();
    expect(conversionRate(1, undefined)).toBeNull();
  });
});

describe("fillGoalSeries", () => {
  it("fills every bucket of the range, with zeros where nothing converted", () => {
    const now = new Date("2026-12-04T15:30:00Z");
    const range = resolveRange({ range: "7d" }, now);
    const series = fillGoalSeries(range, [{ t: "2026-12-03T00:00:00Z", visitors: 2, conversions: 3 }], now);
    expect(series).toHaveLength(7);
    expect(series.find((p) => p.t === "2026-12-03T00:00:00.000Z")).toEqual({ t: "2026-12-03T00:00:00.000Z", visitors: 2, conversions: 3 });
    expect(series.filter((p) => p.visitors === 0)).toHaveLength(6);
  });
});

describe("goalDetail and loadGoalPage", () => {
  const now = new Date("2026-12-04T15:30:00Z");
  const range = resolveRange({ range: "7d" }, now);
  const google = { referrer: "https://www.google.com/search" };
  const stats = new MemoryStats([
    // a: from Google, signs up twice the same day (one visit, two conversions), on a phone in India.
    e("a", "/", { ...google, device: "mobile", country: "IN" }),
    signup("a", { ts: "2026-12-03T10:05:00Z", device: "mobile", country: "IN", props: JSON.stringify({ plan: "pro" }) }),
    signup("a", { ts: "2026-12-03T10:06:00Z", device: "mobile", country: "IN", props: JSON.stringify({ plan: "pro" }) }),
    // b: from Google, never converts.
    e("b", "/", { ...google, device: "desktop", country: "IN" }),
    // c: direct, signs up on a desktop in the US the next day.
    e("c", "/", { ts: "2026-12-04T09:00:00Z", device: "desktop", country: "US" }),
    signup("c", { ts: "2026-12-04T09:01:00Z", device: "desktop", country: "US", props: JSON.stringify({ plan: "free" }) }),
    // d: direct, only browses.
    e("d", "/blog", { device: "desktop", country: "US" }),
    // Last period: one sign-up out of two visitors.
    e("x", "/", { ts: "2026-11-27T10:00:00Z" }),
    signup("x", { ts: "2026-11-27T10:01:00Z" }),
    e("y", "/", { ts: "2026-11-27T11:00:00Z" }),
  ]);
  const goal: Goal = { id: "g1", siteId: "s1", kind: "event", match: "signup", name: "Sign up", createdAt: new Date("2026-11-01T00:00:00Z") };

  it("counts converting visitors, conversions, a series and where they came from", async () => {
    const d = await stats.goalDetail("s1", range, goal, 10, now);
    expect(d).toMatchObject({ visitors: 2, conversions: 3 });
    expect(d.series.reduce((s, p) => s + p.conversions, 0)).toBe(3);
    expect(d.series.find((p) => p.t.startsWith("2026-12-03"))).toMatchObject({ visitors: 1, conversions: 2 });
    expect(d.pages).toEqual([{ key: "/pricing", visitors: 2, events: 3 }]);
    expect(d.sources.map((r) => r.visitors)).toEqual([1, 1]);
    expect(d.sources.find((r) => r.key === "")).toEqual({ key: "", visitors: 1, events: 1 });
    expect(d.sources.find((r) => r.key !== "")).toMatchObject({ visitors: 1, events: 2 });
    expect(d.devices).toEqual([
      { key: "mobile", visitors: 1, events: 2 },
      { key: "desktop", visitors: 1, events: 1 },
    ]);
  });

  it("adds each row's own rate, the overall rate and the change from the last period", async () => {
    const page = await loadGoalPage(stats, goal, "s1", range, { now });
    expect(page.totalVisitors).toBe(4);
    expect(page.rate).toBe(0.5);
    // Last period: 1 of 2 visitors (50%), now 2 of 4: rate unchanged, visitors doubled.
    expect(page.change).toEqual({ visitors: 100, conversions: 200, rate: 0 });
    expect(page.countries.find((r) => r.key === "IN")?.rate).toBe(0.5);
    expect(page.countries.find((r) => r.key === "US")?.rate).toBe(0.5);
    expect(page.devices.find((r) => r.key === "mobile")?.rate).toBe(1);
    expect(page.devices.find((r) => r.key === "desktop")?.rate).toBeCloseTo(1 / 3);
    expect(page.sources.find((r) => r.key === "")?.rate).toBe(0.5);
  });

  it("breaks event goals down by a property and ignores unknown ones", async () => {
    const page = await loadGoalPage(stats, goal, "s1", range, { now, property: "nope" });
    expect(page.properties).toMatchObject({ keys: ["plan"], selected: "plan" });
    expect(page.properties!.rows.map((r) => r.key).sort()).toEqual(["free", "pro"]);
  });

  it("has no properties for page goals", async () => {
    const pricing: Goal = { ...goal, kind: "page", match: "/blog" };
    const page = await loadGoalPage(stats, pricing, "s1", range, { now });
    expect(page.properties).toBeNull();
    expect(page).toMatchObject({ visitors: 1, conversions: 1, rate: 0.25 });
  });
});
