import { describe, expect, it } from "vitest";
import type { SiteCard } from "./load";
import { allSitesView, parseViewOptions } from "./view";

const ok = (id: string, name: string, visitors: number, previous: number, pageviews = visitors * 2): SiteCard => ({
  site: { id, name, domain: `${id}.example`, timezone: "UTC" },
  ok: true,
  summary: { visitors, pageviews },
  previous: { visitors: previous, pageviews: previous * 2 },
  trend: [],
});
const failed = (id: string, name: string): SiteCard => ({ site: { id, name, domain: `${id}.example`, timezone: "UTC" }, ok: false });

const cards = [ok("a", "Alpha", 100, 50), ok("b", "beta", 300, 300, 400), failed("c", "Gamma"), ok("d", "Delta", 100, 0, 900)];
const ids = (v: ReturnType<typeof allSitesView>) => v.cards.map((c) => c.card.site.id);

describe("parseViewOptions", () => {
  it("defaults to no search, by visitors, grid", () => {
    expect(parseViewOptions({})).toEqual({ q: "", sort: "visitors", layout: "grid" });
  });
  it("reads known values and ignores unknown ones", () => {
    expect(parseViewOptions({ q: "  shop ", sort: "change", view: "list" })).toEqual({ q: "shop", sort: "change", layout: "list" });
    expect(parseViewOptions({ sort: "nope", view: "table" })).toEqual({ q: "", sort: "visitors", layout: "grid" });
  });
  it("caps the search text", () => {
    expect(parseViewOptions({ q: "x".repeat(500) }).q).toHaveLength(100);
  });
});

describe("allSitesView", () => {
  it("sorts by visitors, ties by name, failed sites last", () => {
    expect(ids(allSitesView(cards, { q: "", sort: "visitors" }))).toEqual(["b", "a", "d", "c"]);
  });
  it("sorts by pageviews", () => {
    expect(ids(allSitesView(cards, { q: "", sort: "pageviews" }))).toEqual(["d", "b", "a", "c"]);
  });
  it("sorts by change, with unknown change after known ones", () => {
    const v = allSitesView(cards, { q: "", sort: "change" });
    expect(ids(v)).toEqual(["a", "b", "d", "c"]);
    expect(v.cards.map((c) => c.change)).toEqual([100, 0, null, null]);
  });
  it("sorts by name, ignoring case", () => {
    expect(ids(allSitesView(cards, { q: "", sort: "name" }))).toEqual(["a", "b", "d", "c"]);
  });
  it("searches name and domain, case-insensitive, and keeps totals for every site", () => {
    const v = allSitesView(cards, { q: "GAM", sort: "visitors" });
    expect(ids(v)).toEqual(["c"]);
    expect(ids(allSitesView(cards, { q: "b.example", sort: "visitors" }))).toEqual(["b"]);
    expect(v.totals).toEqual({ visitors: 500, pageviews: 1500, visitorsChange: 43, pageviewsChange: 114, counted: 3 });
  });
  it("has no change when nothing came before", () => {
    expect(allSitesView([ok("x", "X", 10, 0)], { q: "", sort: "visitors" }).totals).toMatchObject({ visitorsChange: null, pageviewsChange: null });
  });
});
