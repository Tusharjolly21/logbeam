import { describe, expect, it } from "vitest";
import { planPriceIn } from "./local-currency";
import { checkoutCurrency, CURRENCY_COOKIE, pricingCurrency, readCookie } from "./price-currency";

describe("pricing page currency", () => {
  it("shows the visitor's own currency when the selling provider charges in it", () => {
    expect(pricingCurrency("IN", "polar").currency).toBe("inr");
    expect(pricingCurrency("de", "polar").currency).toBe("eur");
    expect(pricingCurrency("RU", "polar").currency).toBe("usd");
    expect(pricingCurrency(null, "polar").currency).toBe("usd");
    expect(pricingCurrency("IN", "dodo").currency).toBe("inr");
    expect(pricingCurrency("JP", "dodo").currency).toBe("jpy");
    expect(pricingCurrency("IN", null)).toEqual({ currency: "usd", choices: ["usd"] });
    expect(pricingCurrency("IN", "stripe")).toEqual({ currency: "usd", choices: ["usd"] });
  });

  it("with Dodo, offers only Dodo's currencies and charges the rest in dollars", () => {
    // Kenya's shilling is priced for Polar but Dodo does not charge in it.
    expect(pricingCurrency("KE", "polar").currency).toBe("kes");
    expect(pricingCurrency("KE", "dodo").currency).toBe("usd");
    expect(pricingCurrency("KE", "dodo").choices).not.toContain("kes");
    // Kenya's price level still applies: a Kenyan buyer may pick rupees, which Dodo charges in.
    expect(pricingCurrency("KE", "dodo").choices).toContain("inr");
    expect(pricingCurrency("KE", "dodo", "kes").currency).toBe("usd");
    expect(pricingCurrency("US", "dodo").choices).not.toContain("inr");
    expect(pricingCurrency("US", "dodo", "eur").currency).toBe("eur");
  });

  it("offers the visitor's own currency first, then dollars, and nothing cheaper than theirs", () => {
    const india = pricingCurrency("IN", "polar").choices;
    expect(india.slice(0, 2)).toEqual(["inr", "usd"]);
    expect(india).toContain("eur");
    const us = pricingCurrency("US", "polar").choices;
    expect(us[0]).toBe("usd");
    expect(us).not.toContain("inr");
  });

  it("keeps a picked currency only when the visitor may pay in it", () => {
    expect(pricingCurrency("IN", "polar", "eur").currency).toBe("eur");
    expect(pricingCurrency("US", "polar", "inr").currency).toBe("usd");
    expect(pricingCurrency("IN", "polar", "zzz").currency).toBe("inr");
  });

  it("sends checkout only a currency the buyer may pay in", () => {
    expect(checkoutCurrency("IN", "polar", "usd")).toBe("usd");
    expect(checkoutCurrency("IN", "polar", "inr")).toBe("inr");
    expect(checkoutCurrency("US", "polar", "inr")).toBeNull();
    expect(checkoutCurrency("IN", "polar", "")).toBeNull();
    expect(checkoutCurrency("IN", "polar", "xyz")).toBeNull();
    expect(checkoutCurrency("IN", null, "usd")).toBeNull();
  });

  it("always tells Dodo the currency, so it charges the price LogBeam showed", () => {
    expect(checkoutCurrency("IN", "dodo", "")).toBe("inr");
    expect(checkoutCurrency("IN", "dodo", "usd")).toBe("usd");
    expect(checkoutCurrency("US", "dodo", "inr")).toBe("usd");
    expect(checkoutCurrency("DE", "dodo", null)).toBe("eur");
    expect(checkoutCurrency("KE", "dodo", "kes")).toBe("usd");
    expect(checkoutCurrency(null, "dodo", undefined)).toBe("usd");
  });

  it("reads one cookie from a Cookie header", () => {
    expect(readCookie("a=1; lb_currency=eur; b=2", CURRENCY_COOKIE)).toBe("eur");
    expect(readCookie("a=1", CURRENCY_COOKIE)).toBeNull();
    expect(readCookie(null, CURRENCY_COOKIE)).toBeNull();
  });

  it("prices the card like checkout does, yearly spread over 12 months", () => {
    const cents = { month: 900, year: 9000 };
    expect(planPriceIn(cents, "month", "usd")).toEqual({ total: 900, perMonth: 900 });
    expect(planPriceIn(cents, "year", "usd")).toEqual({ total: 9000, perMonth: 750 });
    expect(planPriceIn(cents, "month", "inr")).toEqual({ total: 36_900, perMonth: 36_900 });
    expect(planPriceIn(cents, "year", "inr")).toEqual({ total: 369_000, perMonth: 30_750 });
    expect(planPriceIn(cents, "year", "jpy")).toEqual({ total: 15_000, perMonth: 1_250 });
  });
});
