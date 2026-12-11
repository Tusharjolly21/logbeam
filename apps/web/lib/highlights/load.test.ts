import { describe, expect, it, vi } from "vitest";
import type { DateRange } from "../range";
import type { Filter } from "../stats/filters";
import type { Row, Summary } from "../stats/types";
import { isComparable, loadHighlights, type HighlightStats } from "./load";

const day = (d: string) => new Date(`${d}T00:00:00Z`);
const range = (start: string, end: string): DateRange => ({ preset: "7d", start: day(start), end: day(end), interval: "day", timeZone: "UTC" });
const current = range("2026-12-03", "2026-12-10");
const previous = range("2026-11-26", "2026-12-03");
const rows = (entries: Record<string, number>): Row[] => Object.entries(entries).map(([key, visitors]) => ({ key, visitors, pageviews: visitors }));

/** A store whose numbers depend on the period: Google lost visitors to /pricing, everything else held. */
function store(over: Partial<HighlightStats> = {}) {
  const isNow = (r: DateRange) => r.start.getTime() === current.start.getTime();
  const calls: { dimension: string; filters: readonly Filter[] }[] = [];
  const s: HighlightStats = {
    summary: async (_id, r): Promise<Summary> => ({ visitors: 1000, pageviews: 2000 }),
    breakdown: async (_id, r, dimension, _limit, filters = []) => {
      calls.push({ dimension, filters });
      if (dimension === "source") return rows(isNow(r) ? { "google.com": 300, "": 700 } : { "google.com": 500, "": 500 });
      if (dimension === "entry_page") return rows(isNow(r) ? { "/pricing": 90, "/": 210 } : { "/pricing": 260, "/": 240 });
      return [];
    },
    revenueSummary: async () => ({ currency: "", grossCents: 0, refundedCents: 0, netCents: 0, purchases: 0, refunds: 0, payingCustomers: 0, otherCurrencyEvents: 0, convertedEvents: 0, ratesDate: "" }),
    attribution: async () => [],
    problemGroups: async () => [],
    ...over,
  };
  return { s, calls };
}

describe("isComparable", () => {
  it("needs the whole period before to be counted", () => {
    expect(isComparable(previous, day("2026-11-26"))).toBe(true);
    expect(isComparable(previous, day("2026-11-01"))).toBe(true);
    expect(isComparable(previous, new Date("2026-11-27T09:00:00Z"))).toBe(false);
  });
});

describe("loadHighlights", () => {
  it("reads the breakdowns, then the landing pages of the source that moved", async () => {
    const { s, calls } = store();
    const result = await loadHighlights(s, "site", current, previous, day("2026-01-01"));
    expect(result.comparable).toBe(true);
    expect(result.items[0]).toMatchObject({ kind: "traffic", move: { key: "google.com" }, page: { key: "/pricing" } });
    expect(calls.filter((c) => c.dimension === "entry_page").map((c) => c.filters)).toEqual([
      [{ dimension: "source", op: "is", value: "google.com" }],
      [{ dimension: "source", op: "is", value: "google.com" }],
    ]);
  });

  it("reads no changes when the period before was not wholly counted", async () => {
    const { s, calls } = store();
    const result = await loadHighlights(s, "site", current, previous, day("2026-12-01"));
    expect(result).toMatchObject({ comparable: false, items: [] });
    expect(calls).toEqual([]);
  });

  it("still shows the rest when buyers or problems cannot be read", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const { s } = store({
      revenueSummary: async () => {
        throw new Error("down");
      },
      problemGroups: async () => {
        throw new Error("down");
      },
    });
    const result = await loadHighlights(s, "site", current, previous, day("2026-01-01"));
    expect(result.items.length).toBeGreaterThan(0);
    expect(error).toHaveBeenCalledTimes(2);
    error.mockRestore();
  });

  it("reads buyers by source in the period's currency, and the period before", async () => {
    const attribution = vi.fn<HighlightStats["attribution"]>(async (_id, r) =>
      r.start.getTime() === current.start.getTime() ? [{ key: "reddit.com", revenueCents: 24_000, purchases: 3, customers: 3 }] : [],
    );
    const { s } = store({
      revenueSummary: async () => ({ currency: "USD", grossCents: 24_000, refundedCents: 0, netCents: 24_000, purchases: 3, refunds: 0, payingCustomers: 3, otherCurrencyEvents: 0, convertedEvents: 0, ratesDate: "" }),
      attribution,
    });
    const result = await loadHighlights(s, "site", current, previous, day("2026-01-01"));
    expect(result.items).toContainEqual(expect.objectContaining({ kind: "buyers", source: "reddit.com", buyers: 3, previousBuyers: 0 }));
    expect(attribution.mock.calls.map((c) => [c[2], c[3]])).toEqual([
      ["source", "USD"],
      ["source", "USD"],
    ]);
  });
});
