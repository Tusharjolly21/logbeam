import { describe, expect, it } from "vitest";
import { summarizeRevenue } from "./summary";
import { NO_REVENUE } from "./types";
import type { ExchangeRates } from "./rates";

const RATES: ExchangeRates = { date: "2026-12-10", perUsd: { USD: 1, INR: 92.78, EUR: 0.95 } };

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
    ).toEqual({ currency: "USD", grossCents: 12_700, refundedCents: 2_900, netCents: 9_800, purchases: 3, refunds: 1, payingCustomers: 2, otherCurrencyEvents: 0, convertedEvents: 0, ratesDate: "" });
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

  it("converts other currencies at the day's rate and picks the biggest in dollars", () => {
    // Today on nexus-ui.com: ₹3,499 paid in rupees and $79.99 in dollars.
    const s = summarizeRevenue(
      [
        { currency: "INR", type: "purchase", events: 1, cents: 349_900, payingCustomers: 1 },
        { currency: "USD", type: "purchase", events: 1, cents: 7_999, payingCustomers: 1 },
      ],
      RATES,
    );
    expect(s).toEqual({
      currency: "USD",
      grossCents: 7_999 + 3_771,
      refundedCents: 0,
      netCents: 7_999 + 3_771,
      purchases: 2,
      refunds: 0,
      payingCustomers: 2,
      otherCurrencyEvents: 0,
      convertedEvents: 1,
      ratesDate: "2026-12-10",
    });
  });

  it("converts refunds too, and only counts a currency the rates lack", () => {
    const s = summarizeRevenue(
      [
        { currency: "USD", type: "purchase", events: 2, cents: 10_000, payingCustomers: 2 },
        { currency: "EUR", type: "refund", events: 1, cents: 950, payingCustomers: 0 },
        { currency: "XTS", type: "purchase", events: 3, cents: 99_999_999, payingCustomers: 3 },
      ],
      RATES,
    );
    expect(s).toMatchObject({ currency: "USD", grossCents: 10_000, refundedCents: 1_000, netCents: 9_000, convertedEvents: 1, otherCurrencyEvents: 3 });
  });

  it("does not count a period with nothing converted as converted", () => {
    const s = summarizeRevenue([{ currency: "USD", type: "purchase", events: 1, cents: 500, payingCustomers: 1 }], RATES);
    expect(s).toMatchObject({ convertedEvents: 0, ratesDate: "" });
  });
});
