import { describe, expect, it } from "vitest";
import type { DateRange } from "../range";
import type { Filter } from "../stats/filters";
import type { Row } from "../stats/types";
import { directionOf, explainChange, type ExplainInput, type PeriodRows } from "./explain";
import { loadExplanation } from "./load";
import { explanationText, headline, reason } from "./text";

const rows = (o: Record<string, number>): Row[] => Object.entries(o).map(([key, visitors]) => ({ key, visitors, pageviews: visitors }));
const period = (current: Record<string, number>, previous: Record<string, number>): PeriodRows => ({ current: rows(current), previous: rows(previous) });

/** A site with steady Google traffic and a Hacker News post on top. */
function hnSpike(): ExplainInput {
  return {
    current: 1700,
    previous: 500,
    breakdowns: {
      source: period({ "google.com": 420, "news.ycombinator.com": 1180, "": 100 }, { "google.com": 400, "": 100 }),
      entry_page: period({ "/": 500, "/pricing": 1200 }, { "/": 450, "/pricing": 50 }),
      country: period({ US: 1000, IN: 700 }, { US: 300, IN: 200 }),
      device: period({ desktop: 1300, mobile: 400 }, { desktop: 380, mobile: 120 }),
    },
  };
}

describe("directionOf", () => {
  it("calls small changes steady, in share and in visitors", () => {
    expect(directionOf(105, 100)).toBe("flat");
    expect(directionOf(8, 0)).toBe("flat");
    expect(directionOf(1050, 1000)).toBe("flat");
    expect(directionOf(130, 100)).toBe("up");
    expect(directionOf(70, 100)).toBe("down");
    expect(directionOf(40, 0)).toBe("up");
  });
});

describe("explainChange", () => {
  it("names a new source as the lead driver of a spike", () => {
    const e = explainChange(hnSpike());
    expect(e.direction).toBe("up");
    expect(e.change).toBeCloseTo(2.4);
    expect(e.drivers[0]).toMatchObject({ dimension: "source", key: "news.ycombinator.com", isNew: true, delta: 1180 });
    expect(e.broad).toBe(false);
  });

  it("does not blame the values that only grew with everything else", () => {
    const e = explainChange(hnSpike());
    // US and desktop grew the most in visitors but at about the site's own rate.
    expect(e.drivers.map((d) => d.key)).not.toContain("US");
    expect(e.drivers.map((d) => d.key)).not.toContain("desktop");
  });

  it("does not name a value that only moved a little faster than the site", () => {
    // Direct grew 29% while the site grew 26%: most of its gain is the site's own growth.
    const e = explainChange({ current: 1260, previous: 1000, breakdowns: { source: period({ "": 450, b: 810 }, { "": 350, b: 650 }) } });
    expect(e.broad).toBe(true);
  });

  it("calls an even rise broad", () => {
    const e = explainChange({
      current: 1200,
      previous: 1000,
      breakdowns: { source: period({ a: 600, b: 360, c: 240 }, { a: 500, b: 300, c: 200 }), country: period({ US: 720, DE: 480 }, { US: 600, DE: 400 }) },
    });
    expect(e.direction).toBe("up");
    expect(e.broad).toBe(true);
    expect(reason(e)).toBe("The rise is spread across sources, pages and countries, with no single cause.");
  });

  it("explains a drop by a source that went quiet", () => {
    const e = explainChange({
      current: 600,
      previous: 1000,
      breakdowns: { source: period({ "google.com": 590, "": 10 }, { "google.com": 600, "t.co": 390, "": 10 }) },
    });
    expect(e.direction).toBe("down");
    expect(e.drivers[0]).toMatchObject({ key: "t.co", gone: true, delta: -390 });
    expect(reason(e)).toBe("Most of the drop is t.co, which sent no visitors this time.");
  });

  it("keeps one driver per dimension and at most three", () => {
    const e = explainChange({
      current: 2000,
      previous: 1000,
      breakdowns: {
        source: period({ x: 700, y: 600, z: 700 }, { x: 100, y: 200, z: 700 }),
        entry_page: period({ "/a": 1100, "/b": 900 }, { "/a": 200, "/b": 800 }),
        country: period({ IN: 900, US: 1100 }, { IN: 100, US: 900 }),
        device: period({ mobile: 1200, desktop: 800 }, { mobile: 300, desktop: 700 }),
      },
    });
    expect(e.drivers).toHaveLength(3);
    expect(new Set(e.drivers.map((d) => d.dimension)).size).toBe(3);
  });

  it("does not call a value new when the previous list was cut before it", () => {
    const input: ExplainInput = {
      current: 400,
      previous: 200,
      breakdowns: { source: { current: rows({ a: 300, b: 100 }), previous: rows({ b: 150, c: 50 }), previousTruncated: true } },
    };
    const lead = explainChange(input).drivers[0]!;
    expect(lead).toMatchObject({ key: "a", previous: 50, isNew: false });
  });

  it("says where the lead source's visitors landed", () => {
    const e = explainChange({ ...hnSpike(), landing: { source: "news.ycombinator.com", rows: period({ "/pricing": 1100, "/": 80 }, {}) } });
    expect(e.landing).toMatchObject({ key: "/pricing" });
    expect(explanationText(e)).toBe(
      "Visitors are up 240% (+1,200). Most of the rise came from news.ycombinator.com, a new source, landing on /pricing.",
    );
  });

  it("leads with the source when its landing page moved about as much", () => {
    const e = explainChange({
      current: 1500,
      previous: 1000,
      breakdowns: { source: period({ hn: 700, "": 800 }, { hn: 150, "": 850 }), entry_page: period({ "/post": 760, "/": 740 }, { "/post": 60, "/": 940 }) },
    });
    expect(e.drivers.map((d) => d.dimension)).toEqual(["source", "entry_page"]);
  });

  it("ignores landing rows for a different source", () => {
    const e = explainChange({ ...hnSpike(), landing: { source: "google.com", rows: period({ "/pricing": 1100 }, {}) } });
    expect(e.landing).toBeNull();
  });

  it("reads a start from nothing", () => {
    const e = explainChange({ current: 50, previous: 0, breakdowns: { source: period({ "github.com": 50 }, {}) } });
    expect(e.change).toBeNull();
    expect(headline(e)).toBe("Visitors went from none to 50.");
    expect(e.drivers[0]).toMatchObject({ key: "github.com", isNew: true });
  });

  it("says steady with no reason", () => {
    const e = explainChange({ current: 102, previous: 100, breakdowns: {} });
    expect(e.drivers).toEqual([]);
    expect(headline(e)).toBe("Visitors are steady: 102 against 100 in the previous period.");
    expect(reason(e)).toBeNull();
    expect(headline(explainChange({ current: 0, previous: 0, breakdowns: {} }))).toBe("No visitors in this period or the one before.");
  });

  it("words drops by country, page and device", () => {
    const base = { current: 500, previous: 1000 };
    expect(reason(explainChange({ ...base, breakdowns: { country: period({ US: 450, IN: 50 }, { US: 500, IN: 500 }) } }))).toBe("Most of the drop is visitors in India (−450).");
    expect(reason(explainChange({ ...base, breakdowns: { entry_page: period({ "/": 450, "/blog": 50 }, { "/": 500, "/blog": 500 }) } }))).toBe(
      "Most of the drop is /blog, with 450 fewer visits starting there.",
    );
    expect(reason(explainChange({ ...base, breakdowns: { device: period({ desktop: 450, mobile: 50 }, { desktop: 500, mobile: 500 }) } }))).toBe("Most of the drop is mobile visitors (−450).");
  });
});

describe("loadExplanation", () => {
  const range = (start: string): DateRange => ({ preset: "custom", start: new Date(start), end: new Date(Date.parse(start) + 86_400_000), interval: "hour", timeZone: "UTC" });
  const now = range("2026-12-08T00:00:00Z");
  const before = range("2026-12-07T00:00:00Z");
  const data = (r: DateRange) => (r.start.getTime() === now.start.getTime() ? hnSpike() : null);

  it("reads both periods and the lead source's entry pages", async () => {
    const calls: { dimension: string; filters: readonly Filter[] }[] = [];
    const stats = {
      async summary(_site: string, r: DateRange) {
        const d = hnSpike();
        return { visitors: data(r) ? d.current : d.previous, pageviews: 0 };
      },
      async breakdown(_site: string, r: DateRange, dimension: string, _limit: number, filters: readonly Filter[] = []) {
        calls.push({ dimension, filters });
        const cur = !!data(r);
        if (filters.some((f) => f.dimension === "source")) return cur ? rows({ "/pricing": 1100, "/": 80 }) : [];
        const p = hnSpike().breakdowns[dimension as "source"]!;
        return [...(cur ? p.current : p.previous)];
      },
    };
    const e = await loadExplanation(stats, "site", now, before);
    expect(e.drivers[0]?.key).toBe("news.ycombinator.com");
    expect(e.landing?.key).toBe("/pricing");
    expect(calls.filter((c) => c.filters.length > 0)).toEqual([
      { dimension: "entry_page", filters: [{ dimension: "source", value: "news.ycombinator.com" }] },
      { dimension: "entry_page", filters: [{ dimension: "source", value: "news.ycombinator.com" }] },
    ]);
  });
});
