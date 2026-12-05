import { describe, expect, it } from "vitest";
import { summarizeRevenue } from "./summary";
import { NO_REVENUE } from "./types";

describe("summarizeRevenue", () => {
  it("is empty without events", () => {
    expect(summarizeRevenue([])).toEqual(NO_REVENUE);
  });

  it("nets refunds off purchases", () => {
    expect(
      summarizeRevenue([
        { currency: "USD", type: "purchase", events: 3, cents: 12_700, payingCustomers: 2 },
        { currency: "USD", type: "refund", events: 1, cents: 2_900, payingCustomers: 0 },
      ]),
    ).toEqual({ currency: "USD", grossCents: 12_700, refundedCents: 2_900, netCents: 9_800, purchases: 3, refunds: 1, payingCustomers: 2, otherCurrencyEvents: 0 });
  });

  it("uses the currency with the most purchase revenue and only counts the rest", () => {
    const s = summarizeRevenue([
      { currency: "EUR", type: "purchase", events: 5, cents: 5_000, payingCustomers: 5 },
      { currency: "USD", type: "purchase", events: 2, cents: 20_000, payingCustomers: 2 },
      { currency: "EUR", type: "refund", events: 1, cents: 1_000, payingCustomers: 0 },
    ]);
    expect(s).toMatchObject({ currency: "USD", grossCents: 20_000, purchases: 2, otherCurrencyEvents: 6, netCents: 20_000 });
  });

  it("breaks a tie alphabetically", () => {
    const s = summarizeRevenue([
      { currency: "USD", type: "purchase", events: 1, cents: 1_000, payingCustomers: 1 },
      { currency: "EUR", type: "purchase", events: 1, cents: 1_000, payingCustomers: 1 },
    ]);
    expect(s.currency).toBe("EUR");
  });

  it("keeps a refund-only period in that currency with negative net", () => {
    expect(summarizeRevenue([{ currency: "USD", type: "refund", events: 1, cents: 500, payingCustomers: 0 }])).toMatchObject({ currency: "USD", netCents: -500, refunds: 1 });
  });
});
