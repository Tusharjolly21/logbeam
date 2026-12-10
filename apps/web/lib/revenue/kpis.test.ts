import { describe, expect, it } from "vitest";
import { revenueKpis } from "./kpis";
import { NO_REVENUE, type RevenueSummary } from "./types";

const usd = (netCents: number): RevenueSummary => ({ ...NO_REVENUE, currency: "USD", grossCents: netCents, netCents, purchases: 1, payingCustomers: 1 });

describe("revenueKpis", () => {
  it("is null when there is no revenue to show", () => {
    expect(revenueKpis(NO_REVENUE, NO_REVENUE, 100, 100)).toBeNull();
  });

  it("gives net revenue and revenue per visitor with their change", () => {
    expect(revenueKpis(usd(30_000), usd(20_000), 1000, 800)).toEqual({ currency: "USD", netCents: 30_000, netChange: 50, perVisitorCents: 30, perVisitorChange: 20, previousNetCents: 20_000, previousPerVisitorCents: 25 });
  });

  it("shows no change without earlier revenue or in another currency", () => {
    expect(revenueKpis(usd(30_000), NO_REVENUE, 1000, 800)).toMatchObject({ netChange: null, perVisitorChange: null });
    expect(revenueKpis(usd(30_000), { ...usd(20_000), currency: "EUR" }, 1000, 800)).toMatchObject({ netChange: null, previousNetCents: null, previousPerVisitorCents: null });
  });

  it("shows zero per visitor when nobody visited", () => {
    expect(revenueKpis(usd(500), NO_REVENUE, 0, 0)).toMatchObject({ perVisitorCents: 0 });
  });
});
