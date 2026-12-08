import { describe, expect, it } from "vitest";
import type { DateRange } from "../range";
import { MemoryStats, type StoredEvent } from "../stats/memory";
import type { Point, StatsSource, Summary } from "../stats/types";
import { loadSiteCards, mapLimit, SITE_CONCURRENCY, type SiteRef } from "./load";

const now = new Date("2026-12-08T12:00:00Z");
let n = 0;
const view = (site: string, ts: string, visitor: string): StoredEvent => ({
  event_id: `e${++n}`,
  site_id: site,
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
});

const site = (id: string, timezone = "UTC"): SiteRef => ({ id, name: id.toUpperCase(), domain: `${id}.example`, timezone });

describe("loadSiteCards", () => {
  it("loads each site's totals, previous period and visitor trend", async () => {
    const stats = new MemoryStats([
      view("a", "2026-12-07T10:00:00Z", "v1"),
      view("a", "2026-12-08T10:00:00Z", "v2"),
      view("a", "2026-12-08T10:01:00Z", "v2"),
      view("a", "2026-11-30T10:00:00Z", "old"), // previous 7 days
      view("b", "2026-12-08T09:00:00Z", "v9"),
    ]);
    const [a, b] = await loadSiteCards(stats, [site("a"), site("b")], { range: "7d" }, now);
    expect(a).toMatchObject({ ok: true, summary: { visitors: 2, pageviews: 3 }, previous: { visitors: 1, pageviews: 1 } });
    expect(a!.ok && a!.trend).toEqual([0, 0, 0, 0, 0, 1, 1]);
    expect(b).toMatchObject({ ok: true, summary: { visitors: 1, pageviews: 1 }, previous: { visitors: 0, pageviews: 0 } });
  });

  it("counts each site over the same choice in its own time zone", async () => {
    const seen: { id: string; range: DateRange }[] = [];
    const spy: Pick<StatsSource, "summary" | "series"> = {
      summary: async (id, range) => {
        seen.push({ id, range });
        return { visitors: 0, pageviews: 0 };
      },
      series: async () => [],
    };
    await loadSiteCards(spy, [site("utc"), site("kolkata", "Asia/Kolkata")], { range: "today" }, now);
    const start = (id: string) => seen.find((s) => s.id === id)!.range.start.toISOString();
    expect(start("utc")).toBe("2026-12-08T00:00:00.000Z");
    expect(start("kolkata")).toBe("2026-12-07T18:30:00.000Z");
  });

  it("marks a site whose query fails and still loads the rest", async () => {
    const errors: string[] = [];
    const flaky: Pick<StatsSource, "summary" | "series"> = {
      summary: async (id): Promise<Summary> => {
        if (id === "bad") throw new Error("boom");
        return { visitors: 5, pageviews: 7 };
      },
      series: async (): Promise<Point[]> => [{ t: "x", visitors: 5, pageviews: 7 }],
    };
    const cards = await loadSiteCards(flaky, [site("bad"), site("good")], {}, now, (id) => errors.push(id));
    expect(cards.map((c) => c.ok)).toEqual([false, true]);
    expect(errors).toEqual(["bad"]);
  });
});

describe("mapLimit", () => {
  it("keeps order and never runs more than the limit at once", async () => {
    let running = 0;
    let peak = 0;
    const out = await mapLimit([5, 1, 4, 2, 3, 0, 6], 3, async (x) => {
      running++;
      peak = Math.max(peak, running);
      await new Promise((r) => setTimeout(r, x));
      running--;
      return x * 10;
    });
    expect(out).toEqual([50, 10, 40, 20, 30, 0, 60]);
    expect(peak).toBe(3);
  });

  it("handles an empty list and rejects a bad limit", async () => {
    expect(await mapLimit([], SITE_CONCURRENCY, async (x) => x)).toEqual([]);
    await expect(mapLimit([1], 0, async (x) => x)).rejects.toThrow(RangeError);
  });
});
