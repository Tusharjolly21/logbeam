import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { CARD_LIMIT } from "@/lib/dashboard/details";
import { PANELS } from "@/lib/dashboard/panels";
import { BreakdownCard } from "./breakdown-card";

const sources = PANELS.find((p) => p.id === "sources")!;
const rows = (n: number) => Array.from({ length: n }, (_, i) => ({ key: `site${i}.example`, visitors: 100 - i, pageviews: 200 - i }));
const render = (n: number, viewAll = true) =>
  renderToStaticMarkup(createElement(BreakdownCard, { panel: sources, tab: sources.tabs.find((t) => t.dimension === "utm_source")!, rows: rows(n), params: { range: "30d" }, basePath: "/dashboard/s1", viewAll }));

describe("BreakdownCard", () => {
  it("offers View all for the selected tab, keeping the other params, when there are more rows than fit", () => {
    const html = render(CARD_LIMIT + 1);
    expect(html).toContain("View all");
    expect(html).toContain('href="/dashboard/s1?details=utm_source&amp;range=30d"');
    expect(html).toContain(`site${CARD_LIMIT - 1}.example`);
    expect(html).not.toContain(`site${CARD_LIMIT}.example`);
  });
  it("has no View all when every row already fits", () => {
    expect(render(CARD_LIMIT)).not.toContain("View all");
  });
  it("has no View all where it is not offered (the public share page)", () => {
    expect(render(CARD_LIMIT + 1, false)).not.toContain("View all");
  });
  it("shows each row's share of the period's visitors when it knows the total", () => {
    const tab = sources.tabs[0]!;
    const withTotal = renderToStaticMarkup(createElement(BreakdownCard, { panel: sources, tab, rows: rows(3), totalVisitors: 400, params: {}, basePath: "/dashboard/s1" }));
    expect(withTotal).toContain(">25%</span>");
    const small = renderToStaticMarkup(createElement(BreakdownCard, { panel: sources, tab, rows: rows(1), totalVisitors: 2000, params: {}, basePath: "/dashboard/s1" }));
    expect(small).toContain(">5.0%</span>");
    const without = renderToStaticMarkup(createElement(BreakdownCard, { panel: sources, tab, rows: rows(3), params: {}, basePath: "/dashboard/s1" }));
    expect(without).not.toContain("%</span>");
  });
  it("leaves the unknown row out of the Cities card but keeps View all", () => {
    const countries = PANELS.find((p) => p.id === "countries")!;
    const cities = countries.tabs.find((t) => t.dimension === "city")!;
    const placeRows = [{ key: "", visitors: 900, pageviews: 900 }, ...Array.from({ length: CARD_LIMIT }, (_, i) => ({ key: `IN|Maharashtra|City${i}`, visitors: 50 - i, pageviews: 60 - i }))];
    const html = renderToStaticMarkup(createElement(BreakdownCard, { panel: countries, tab: cities, rows: placeRows, params: {}, basePath: "/dashboard/s1", viewAll: true }));
    expect(html).not.toContain("(unknown)");
    expect(html).toContain("City0");
    expect(html).toContain("View all");
    const countryTab = countries.tabs[0]!;
    const withCountries = renderToStaticMarkup(createElement(BreakdownCard, { panel: countries, tab: countryTab, rows: [{ key: "", visitors: 5, pageviews: 5 }], params: {}, basePath: "/dashboard/s1" }));
    expect(withCountries).toContain(countryTab.emptyLabel);
  });
});

describe("rowLink", () => {
  const filter = (k: string) => `filter:${k}`;
  const report = (p: string) => `report:${p}`;
  it("opens a page row's report, and filters by every other row", async () => {
    const { rowLink } = await import("./breakdown-card");
    expect(rowLink("page", filter, report)!("/pricing")).toBe("report:/pricing");
    expect(rowLink("entry_page", filter, report)!("/")).toBe("report:/");
    expect(rowLink("page", filter, report)!("")).toBe("filter:");
    expect(rowLink("source", filter, report)!("google.com")).toBe("filter:google.com");
    expect(rowLink("page", filter, undefined)!("/pricing")).toBe("filter:/pricing");
    expect(rowLink("page", undefined, undefined)).toBeUndefined();
  });
});

describe("BreakdownCard landing money", () => {
  const pages = PANELS.find((p) => p.id === "pages")!;
  const entry = pages.tabs.find((t) => t.dimension === "entry_page")!;
  const rows = [
    { key: "/pricing", visitors: 40, pageviews: 60 },
    { key: "/", visitors: 500, pageviews: 900 },
  ];
  const byPage = new Map([["/pricing", { revenueCents: 9800, purchases: 2, customers: 2, landed: 40, rate: 0.05 }]]);
  const html = (tab = entry) => renderToStaticMarkup(createElement(BreakdownCard, { panel: pages, tab, rows, params: {}, basePath: "/dashboard/s1", landingMoney: { currency: "USD", byPage } }));

  it("shows revenue and the share who bought on the Entry pages tab", () => {
    const out = html();
    expect(out).toContain("Revenue");
    expect(out).toContain("Bought");
    expect(out).toContain("$98.00");
    expect(out).toContain("5.0%");
  });

  it("leaves the other tabs as they were", () => {
    const out = html(pages.tabs[0]);
    expect(out).not.toContain("Revenue");
    expect(out).not.toContain("$98.00");
  });
});
