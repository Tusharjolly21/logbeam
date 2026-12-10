import { describe, expect, it } from "vitest";
import type { PeriodRows } from "../insights/explain";
import type { ProblemsReport } from "../stats/problems";
import type { Row } from "../stats/types";
import { MAX_HIGHLIGHTS, minDelta, pickHighlights, sourcesToSplit, subjectsOf, trafficMoves, type Highlight, type HighlightInput } from "./highlights";

const rows = (entries: Record<string, number>): Row[] => Object.entries(entries).map(([key, visitors]) => ({ key, visitors, pageviews: visitors }));
const period = (current: Record<string, number>, previous: Record<string, number>, extra: Partial<PeriodRows> = {}): PeriodRows => ({
  current: rows(current),
  previous: rows(previous),
  ...extra,
});

const NO_PROBLEMS: ProblemsReport = { notFound: { hits: 0, pages: [] }, rage: { bursts: 0, spots: [] }, forms: { started: 0, left: 0, forms: [] } };

function input(over: Partial<HighlightInput> = {}): HighlightInput {
  return { visitors: { current: 1000, previous: 1000 }, comparable: true, breakdowns: {}, ...over };
}

const kinds = (hs: Highlight[]) => hs.map((h) => (h.kind === "traffic" ? `${h.move.dimension}:${h.move.key}` : `${h.kind}`));

describe("trafficMoves", () => {
  it("finds a source that dropped while the site held steady", () => {
    const moves = trafficMoves(input({ breakdowns: { source: period({ "google.com": 300, "": 700 }, { "google.com": 500, "": 500 }) } }), "source");
    expect(moves.map((m) => [m.key, m.current, m.previous])).toEqual([
      ["google.com", 300, 500],
      ["", 700, 500],
    ]);
  });

  it("ignores a value that only moved with the whole site", () => {
    // Everything doubled: Google doubling too is not news.
    const moves = trafficMoves(input({ visitors: { current: 2000, previous: 1000 }, breakdowns: { source: period({ "google.com": 1000, "bing.com": 1000 }, { "google.com": 500, "bing.com": 500 }) } }), "source");
    expect(moves).toEqual([]);
  });

  it("needs a real change: small or slight moves are left out", () => {
    // 8 visitors is under the minimum; 450 -> 500 is only 11%.
    const moves = trafficMoves(input({ breakdowns: { source: period({ "a.com": 18, "b.com": 500 }, { "a.com": 10, "b.com": 450 }) } }), "source");
    expect(moves).toEqual([]);
  });

  it("scales the minimum with the site: 2% of its visitors", () => {
    expect(minDelta({ current: 100, previous: 50 })).toBe(10);
    expect(minDelta({ current: 50_000, previous: 40_000 })).toBe(1000);
  });

  it("marks new and gone values, never for direct traffic", () => {
    const moves = trafficMoves(
      input({ breakdowns: { source: period({ "reddit.com": 12, "": 600 }, { "twitter.com": 40, "": 650 }) } }),
      "source",
    );
    const byKey = Object.fromEntries(moves.map((m) => [m.key, m]));
    expect(byKey["reddit.com"]).toMatchObject({ isNew: true, current: 12 });
    expect(byKey["twitter.com"]).toMatchObject({ gone: true, previous: 40 });
    expect(byKey[""]).toBeUndefined();
  });

  it("does not call a value new when the earlier list was cut and it may sit below the cut", () => {
    const moves = trafficMoves(input({ breakdowns: { country: period({ BR: 12 }, { US: 900, IN: 50 }, { previousTruncated: true }) } }), "country");
    expect(moves.find((m) => m.key === "BR")).toBeUndefined();
  });

  it("finds nothing when the period before was not wholly counted", () => {
    expect(trafficMoves(input({ comparable: false, breakdowns: { source: period({ "reddit.com": 200 }, {}) } }), "source")).toEqual([]);
  });
});

describe("sourcesToSplit", () => {
  it("names the strongest sources that moved, but not new or gone ones", () => {
    const i = input({ breakdowns: { source: period({ "google.com": 200, "bing.com": 150, "reddit.com": 90, "x.com": 400 }, { "google.com": 500, "bing.com": 300, "x.com": 200, "t.co": 50 }) } });
    expect(sourcesToSplit(i)).toEqual(["google.com", "x.com"]);
  });
});

describe("pickHighlights", () => {
  it("says which landing page carries a source's drop", () => {
    const i = input({
      breakdowns: { source: period({ "google.com": 300, "": 700 }, { "google.com": 500, "": 500 }) },
      sourcePages: [{ source: "google.com", rows: period({ "/pricing": 90, "/": 210 }, { "/pricing": 260, "/": 240 }) }],
    });
    const [first] = pickHighlights(i);
    expect(first).toMatchObject({ kind: "traffic", move: { key: "google.com" }, page: { key: "/pricing", current: 90, previous: 260 } });
  });

  it("leaves the page out when no single page carries most of the change", () => {
    const i = input({
      breakdowns: { source: period({ "google.com": 300, "": 700 }, { "google.com": 500, "": 500 }) },
      sourcePages: [{ source: "google.com", rows: period({ "/a": 100, "/b": 100, "/c": 100 }, { "/a": 170, "/b": 165, "/c": 165 }) }],
    });
    expect(pickHighlights(i)[0]).toMatchObject({ kind: "traffic", page: null });
  });

  it("names a new country", () => {
    const i = input({ breakdowns: { country: period({ US: 800, BR: 14 }, { US: 800 }) } });
    expect(pickHighlights(i)).toMatchObject([{ kind: "traffic", move: { dimension: "country", key: "BR", isNew: true, current: 14 } }]);
  });

  it("puts the source with the most buyers first, weighing a buyer by visitors per buyer", () => {
    const i = input({
      breakdowns: { source: period({ "google.com": 350, "": 650 }, { "google.com": 500, "": 500 }) },
      buyers: {
        currency: "USD",
        current: [
          { key: "", revenueCents: 90_000, purchases: 9, customers: 9 },
          { key: "reddit.com", revenueCents: 24_000, purchases: 3, customers: 3 },
          { key: "google.com", revenueCents: 8_000, purchases: 1, customers: 1 },
        ],
        previous: [],
      },
    });
    const picked = pickHighlights(i);
    // 13 buyers among 1,000 visitors: one buyer weighs ~77 visitors, so 3 buyers (230) beat Google's 150-visitor drop.
    expect(picked[0]).toMatchObject({ kind: "buyers", source: "reddit.com", buyers: 3, revenueCents: 24_000, previousBuyers: 0 });
    expect(kinds(picked)).toEqual(["buyers", "source:google.com", "source:"]);
  });

  it("does not compare buyers with a period it could not count", () => {
    const i = input({ comparable: false, buyers: { currency: "USD", current: [{ key: "reddit.com", revenueCents: 100, purchases: 1, customers: 1 }], previous: null } });
    expect(pickHighlights(i)).toMatchObject([{ kind: "buyers", previousBuyers: null }]);
  });

  it("reports the most visited broken page and where its visitors came from", () => {
    const problems: ProblemsReport = {
      ...NO_PROBLEMS,
      notFound: { hits: 12, pages: [{ path: "/old-docs", hits: 12, last: "2026-12-09T10:00:00Z", sources: [{ from: "/blog/intro", hits: 9 }, { from: "", hits: 3 }] }] },
    };
    expect(pickHighlights(input({ problems }))).toEqual([{ kind: "broken_page", path: "/old-docs", hits: 12, from: "/blog/intro", impact: 24 }]);
  });

  it("skips problems too small to matter", () => {
    const problems: ProblemsReport = {
      notFound: { hits: 2, pages: [{ path: "/x", hits: 2, last: "", sources: [] }] },
      rage: { bursts: 2, spots: [{ path: "/", target: 'button "Pay"', bursts: 2, clicks: 8, visitors: 2 }] },
      forms: NO_PROBLEMS.forms,
    };
    expect(pickHighlights(input({ problems }))).toEqual([]);
  });

  it("keeps at most three, never two about the same page", () => {
    const i = input({
      breakdowns: {
        source: period({ "google.com": 300, "x.com": 300, "bing.com": 50, "": 350 }, { "google.com": 500, "x.com": 150, "bing.com": 150, "": 200 }),
        page: period({ "/pricing": 90, "/": 910 }, { "/pricing": 260, "/": 740 }),
      },
      sourcePages: [{ source: "google.com", rows: period({ "/pricing": 90 }, { "/pricing": 260 }) }],
    });
    const picked = pickHighlights(i);
    expect(picked.length).toBeLessThanOrEqual(MAX_HIGHLIGHTS);
    const subjects = picked.flatMap(subjectsOf);
    expect(new Set(subjects).size).toBe(subjects.length);
    expect(subjects.filter((s) => s === "page:/pricing")).toHaveLength(1);
  });

  it("keeps at most two of one kind when others are there", () => {
    const i = input({
      breakdowns: { source: period({ "a.com": 400, "b.com": 300, "c.com": 200, "": 100 }, { "a.com": 100, "b.com": 100, "c.com": 100, "": 700 }) },
      problems: { ...NO_PROBLEMS, rage: { bursts: 5, spots: [{ path: "/checkout", target: 'button "Pay"', bursts: 5, clicks: 20, visitors: 4 }] } },
    });
    expect(kinds(pickHighlights(i))).toEqual(["source:", "source:a.com", "rage_click"]);
  });

  it("is empty when nothing stands out", () => {
    expect(pickHighlights(input({ breakdowns: { source: period({ "google.com": 510 }, { "google.com": 500 }) }, problems: NO_PROBLEMS }))).toEqual([]);
  });
});
