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
});
