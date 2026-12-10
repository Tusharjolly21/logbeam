import { describe, expect, it } from "vitest";
import { NO_REVENUE, type AttributionRow, type RevenueSummary } from "../revenue/types";
import { periodPhrase, revenueShot, type RevenueShotInput } from "./revenue-shot";

const site = { name: "nexus-ui.com", domain: "nexus-ui.com" };
const money = (netCents: number, over: Partial<RevenueSummary> = {}): RevenueSummary => ({ ...NO_REVENUE, currency: "USD", grossCents: netCents, netCents, purchases: 38, payingCustomers: 31, ...over });
const src = (key: string, revenueCents: number): AttributionRow => ({ key, revenueCents, purchases: 1, customers: 1 });

const SOURCES = [src("google.com", 120_000), src("", 80_000), src("news.ycombinator.com", 60_000), src("x.com", 40_000), src("refund-only.com", -5_000)];

function input(over: Partial<RevenueShotInput> = {}): RevenueShotInput {
  return { options: { hideNumbers: false }, site, rangeLabel: "Last 30 days", summary: money(300_000), previous: money(200_000), sources: SOURCES, ...over };
}

describe("revenueShot", () => {
  it("leads with what the period earned, the change, and how many paid", () => {
    const shot = revenueShot(input());
    expect(shot.headline).toBe("$3,000 earned in 30 days");
    expect(shot.sub).toBe("↑ 50% on the 30 days before · 38 sales from 31 customers");
    expect(shot.section).toEqual({ title: "Revenue", tab: "By source", icon: "coin" });
    expect(shot.hero).toEqual({ kind: "logos" });
  });

  it("lists where buyers first came from by name and logo, with amounts and shares of what they earned", () => {
    const shot = revenueShot(input());
    expect(shot.rows.map((r) => [r.label, r.value, r.share])).toEqual([
      ["Google", "$1,200", "40%"],
      ["Direct / none", "$800.00", "27%"],
      ["Hacker News", "$600.00", "20%"],
      ["X", "$400.00", "13%"],
    ]);
    expect(shot.rows[0]!.mark).toEqual({ kind: "brand", id: "google" });
    expect(shot.rows[1]!.mark).toEqual({ kind: "direct" });
    expect(shot.rows[1]!.bar).toBeCloseTo(80 / 120);
  });

  it("never shows an amount or a count of buyers when numbers are hidden", () => {
    const shot = revenueShot(input({ options: { hideNumbers: true } }));
    expect(shot.headline).toBe("40% of revenue came from Google");
    expect(shot.sub).toBe("↑ 50% on the 30 days before, from 3 sources");
    expect(shot.rows.every((r) => r.value === null)).toBe(true);
    expect(JSON.stringify(shot)).not.toMatch(/\$|\b38\b|\b31\b/);
  });

  it("leaves the change out when the period before earned in another currency or nothing", () => {
    expect(revenueShot(input({ previous: money(100, { currency: "EUR" }) })).sub).toBe("38 sales from 31 customers");
    expect(revenueShot(input({ previous: NO_REVENUE })).sub).toBe("38 sales from 31 customers");
  });

  it("says when nothing was sold", () => {
    const shot = revenueShot(input({ summary: NO_REVENUE, previous: NO_REVENUE, sources: [] }));
    expect(shot).toMatchObject({ headline: "No sales in the last 30 days", rows: [] });
  });

  it("credits direct visits when no named source earned", () => {
    expect(revenueShot(input({ options: { hideNumbers: true }, sources: [src("", 1000)] })).headline).toBe("100% of revenue came from direct visits");
  });
});

describe("periodPhrase", () => {
  it("ends a short sentence with the period", () => {
    expect(periodPhrase("Last 30 days")).toBe("in 30 days");
    expect(periodPhrase("Last 24 hours")).toBe("in 24 hours");
    expect(periodPhrase("Today")).toBe("today");
    expect(periodPhrase("Dec 3")).toBe("on Dec 3");
    expect(periodPhrase("Dec 1 – Dec 5")).toBe("from Dec 1 to Dec 5");
  });
});
