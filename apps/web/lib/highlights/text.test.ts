import { describe, expect, it } from "vitest";
import type { PairedRow } from "../insights/explain";
import type { Highlight, TrafficMove } from "./highlights";
import { changeFigure, highlightFigure, highlightLine, highlightsText, highlightsTitle, periodWords } from "./text";

const week = periodWords("7d");

const move = (over: Partial<TrafficMove> & Pick<TrafficMove, "dimension" | "key" | "current" | "previous">): TrafficMove => ({
  isNew: over.previous === 0,
  gone: over.current === 0,
  excess: over.current - over.previous,
  ...over,
});
const traffic = (m: TrafficMove, page: PairedRow | null = null): Highlight => ({ kind: "traffic", move: m, page, impact: 1 });
const line = (h: Highlight) => highlightLine(h, week);

describe("periodWords and title", () => {
  it("words each preset", () => {
    expect(periodWords("7d")).toEqual({ current: "this week", previous: "the week before" });
    expect(periodWords("today")).toEqual({ current: "today", previous: "yesterday" });
    expect(periodWords("custom").current).toBe("in this period");
  });

  it("counts the things, or says nothing stands out", () => {
    expect(highlightsTitle(3, week)).toBe("3 things to know this week");
    expect(highlightsTitle(1, periodWords("today"))).toBe("1 thing to know today");
    expect(highlightsTitle(0, periodWords("30d"))).toBe("Nothing unusual this month");
  });
});

describe("highlightLine", () => {
  it("names the page that lost a source's visitors", () => {
    const h = traffic(move({ dimension: "source", key: "www.google.com", current: 300, previous: 500 }), { key: "/pricing", current: 90, previous: 150 });
    expect(line(h)).toEqual({ sentence: "/pricing lost 40% of its Google visitors", detail: "90 visitors from Google this week, 150 the week before" });
  });

  it("says the home page in words", () => {
    const h = traffic(move({ dimension: "source", key: "news.ycombinator.com", current: 900, previous: 300 }), { key: "/", current: 600, previous: 100 });
    expect(line(h).sentence).toBe("Hacker News sent 6× as many visitors to the home page");
    const down = traffic(move({ dimension: "source", key: "google.com", current: 300, previous: 500 }), { key: "/", current: 80, previous: 160 });
    expect(line(down).sentence).toBe("The home page lost 50% of its Google visitors");
  });

  it("words a page a source started or stopped sending to", () => {
    expect(line(traffic(move({ dimension: "source", key: "google.com", current: 300, previous: 200 }), { key: "/docs", current: 80, previous: 0 })).sentence).toBe(
      "Google started sending visitors to /docs",
    );
    expect(line(traffic(move({ dimension: "source", key: "google.com", current: 100, previous: 200 }), { key: "/docs", current: 0, previous: 80 }))).toEqual({
      sentence: "Google stopped sending visitors to /docs",
      detail: "0 visitors from Google this week, 80 the week before",
    });
  });

  it("words source changes without a page", () => {
    expect(line(traffic(move({ dimension: "source", key: "reddit.com", current: 3, previous: 0 })))).toEqual({ sentence: "New source: Reddit sent 3 visitors", detail: "None the week before" });
    expect(line(traffic(move({ dimension: "source", key: "t.co", current: 0, previous: 40 }))).sentence).toBe("X sent no visitors this week");
    expect(line(traffic(move({ dimension: "source", key: "bing.com", current: 140, previous: 100 }))).sentence).toBe("Bing sent 40% more visitors");
    expect(line(traffic(move({ dimension: "source", key: "someblog.dev", current: 60, previous: 100 }))).sentence).toBe("someblog.dev sent 40% fewer visitors");
    expect(line(traffic(move({ dimension: "source", key: "", current: 150, previous: 100 })))).toEqual({
      sentence: "50% more direct visits",
      detail: "150 direct visits this week, 100 the week before",
    });
  });

  it("words page and country changes", () => {
    expect(line(traffic(move({ dimension: "page", key: "/blog/launch", current: 250, previous: 100 }))).sentence).toBe("/blog/launch got 2.5× as many visitors");
    expect(line(traffic(move({ dimension: "page", key: "/", current: 70, previous: 100 }))).sentence).toBe("The home page got 30% fewer visitors");
    expect(line(traffic(move({ dimension: "page", key: "/new", current: 12, previous: 0 }))).sentence).toBe("New page: /new got 12 visitors");
    expect(line(traffic(move({ dimension: "country", key: "BR", current: 14, previous: 0 })))).toEqual({ sentence: "New country: Brazil", detail: "14 visitors this week, none the week before" });
    expect(line(traffic(move({ dimension: "country", key: "IN", current: 160, previous: 100 }))).sentence).toBe("60% more visitors from India");
  });

  it("words buyers, saying 'purchases', never 'conversions'", () => {
    const h: Highlight = { kind: "buyers", source: "reddit.com", buyers: 3, revenueCents: 24_000, currency: "USD", previousBuyers: 0, impact: 1 };
    expect(line(h)).toEqual({ sentence: "Reddit sent 3 buyers", detail: "$240.00 in purchases, none the week before" });
    expect(line({ ...h, buyers: 1, previousBuyers: null }).sentence).toBe("Reddit sent 1 buyer");
    expect(line({ ...h, previousBuyers: null }).detail).toBe("$240.00 in purchases");
    expect(line({ ...h, previousBuyers: 5 }).detail).toBe("$240.00 in purchases, 5 the week before");
  });

  it("words problems", () => {
    expect(line({ kind: "broken_page", path: "/old-docs", hits: 12, from: "/blog/intro", impact: 1 })).toEqual({
      sentence: "Broken page /old-docs got 12 visits",
      detail: "Most came from a link on /blog/intro",
    });
    expect(line({ kind: "broken_page", path: "/x", hits: 1, from: "news.ycombinator.com", impact: 1 }).detail).toBe("Most came from Hacker News");
    expect(line({ kind: "broken_page", path: "/x", hits: 4, from: null, impact: 1 }).detail).toBe("Visitors opened a page that was not found");
    expect(line({ kind: "rage_click", path: "/checkout", target: 'button "Pay"', bursts: 5, visitors: 4, impact: 1 })).toEqual({
      sentence: "People kept clicking “Pay” on /checkout",
      detail: "Button clicked again and again 5 times, by 4 visitors",
    });
  });
});

describe("figures", () => {
  it("leads with the change", () => {
    expect(changeFigure(60, 100)).toBe("−40%");
    expect(changeFigure(140, 100)).toBe("+40%");
    expect(changeFigure(250, 100)).toBe("2.5×");
    expect(changeFigure(1500, 100)).toBe("15×");
    expect(changeFigure(5, 0)).toBe("New");
    expect(changeFigure(0, 5)).toBe("Gone");
  });

  it("uses the page's change when a page carries it, and none for buyers or problems", () => {
    expect(highlightFigure(traffic(move({ dimension: "source", key: "google.com", current: 300, previous: 500 }), { key: "/pricing", current: 90, previous: 150 }))).toBe("−40%");
    expect(highlightFigure({ kind: "buyers", source: "x.com", buyers: 1, revenueCents: 1900, currency: "EUR", previousBuyers: null, impact: 1 })).toBeNull();
    expect(highlightFigure({ kind: "broken_page", path: "/x", hits: 4, from: null, impact: 1 })).toBeNull();
  });
});

describe("highlightsText", () => {
  it("gives one plain line per highlight", () => {
    expect(highlightsText([{ kind: "broken_page", path: "/x", hits: 4, from: null, impact: 1 }], week)).toEqual(["Broken page /x got 4 visits. Visitors opened a page that was not found."]);
  });
});
