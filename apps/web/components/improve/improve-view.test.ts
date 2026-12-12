import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { checksOf } from "@/lib/improve/checks";
import type { Improve } from "@/lib/improve/load";
import { sectionsOf } from "@/lib/improve/pick";
import type { Tip } from "@/lib/improve/types";
import { ImproveView } from "./improve-view";

const TIPS: Tip[] = [
  ...Array.from({ length: 7 }, (_, i): Tip => ({ kind: "broken_page", path: `/old-${i}`, hits: 20 - i, from: null, last: "", impact: 20 - i })),
  { kind: "landing_bounce", path: "/pricing", page: { sessions: 400, bounces: 288 }, rest: { sessions: 800, bounces: 328 }, impact: 124 },
  { kind: "buyer_source", direction: "more", source: "reddit.com", buyers: 8, allBuyers: 20, visits: 100, allVisits: 1000, revenueCents: 8000, currency: "USD", impact: 6 },
];

function improve(tips: Tip[], visitors = 1000): Improve {
  const input = { problems: null, speed: null, landing: null, devices: null, funnels: null, buyers: null };
  return { sections: sectionsOf(tips), checks: checksOf(input, tips, new Set(), { problems: false, vitals: false }), visitors };
}

const render = (i: Improve, canEdit = true) =>
  renderToStaticMarkup(createElement(ImproveView, { improve: i, siteId: "s1", params: { range: "30d" }, period: "in the last 30 days", remote: false, canEdit }));

describe("ImproveView", () => {
  it("shows five tips a section and folds the rest under Show more", () => {
    const html = render(improve(TIPS));
    expect(html).toContain("9 things to improve");
    expect(html).toContain("Show 2 more");
    expect(html.indexOf("Fix what&#x27;s broken")).toBeLessThan(html.indexOf("Keep more visitors"));
    expect(html.indexOf("Keep more visitors")).toBeLessThan(html.indexOf("Grow what works"));
  });

  it("links tips to their reports with the page's date range", () => {
    const html = render(improve(TIPS));
    expect(html).toContain('href="/dashboard/s1?f_entry_page=%2Fpricing&amp;range=30d"');
    expect(html).toContain('href="/dashboard/s1/problems?range=30d"');
  });

  it("offers setup links only to people who can set things up", () => {
    expect(render(improve([]))).toContain('href="/dashboard/s1/settings/install"');
    expect(render(improve([]), false)).not.toContain("/settings/install");
  });

  it("says so plainly when there were no visitors", () => {
    const html = render(improve([], 0));
    expect(html).toContain("No visitors in the last 30 days");
    expect(html).not.toContain("things to improve");
  });
});
