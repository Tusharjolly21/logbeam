import { describe, expect, it } from "vitest";
import { DEFAULT_CATALOG } from "./plans";
import {
  canPayIn,
  cleanAmount,
  countryPriceLevel,
  currencyChoices,
  currencyForCountry,
  DODO_CURRENCIES,
  POLAR_CURRENCIES,
  formatLocalPrice,
  isPriceCurrency,
  localPrice,
  localPrices,
  maxAmount,
  minorUnits,
  PRICE_CURRENCIES,
  priceLevel,
  planLocalPrice,
  usdRate,
} from "./regional-prices";

describe("regional prices", () => {
  it("prices in 116 of the 126 currencies Polar charges in, US dollars first", () => {
    expect(PRICE_CURRENCIES).toHaveLength(116);
    expect(PRICE_CURRENCIES[0]).toBe("usd");
    expect(new Set(PRICE_CURRENCIES).size).toBe(116);
    // Left out: the biggest plan would pass the largest price Polar accepts.
    for (const c of ["ars", "cop", "lak", "ugx", "uzs"]) expect(isPriceCurrency(c)).toBe(false);
    expect(isPriceCurrency("inr")).toBe(true);
    expect(isPriceCurrency("rub")).toBe(false);
  });

  it("keeps the catalog's dollar prices exactly", () => {
    for (const p of DEFAULT_CATALOG.plans) {
      expect(localPrice(p.priceCents, "month", "usd")).toBe(p.priceCents.month);
      expect(localPrice(p.priceCents, "year", "usd")).toBe(p.priceCents.year);
    }
  });

  it("charges less where money buys more", () => {
    expect(priceLevel("usd")).toBe("full");
    expect(priceLevel("eur")).toBe("full");
    expect(priceLevel("pln")).toBe("high");
    expect(priceLevel("brl")).toBe("mid");
    expect(priceLevel("inr")).toBe("low");
    // 300K monthly: $9 is ₹369 in India (45%), R$31 in Brazil (60%), €8 in the euro area (full price).
    expect(localPrice(DEFAULT_CATALOG.plans[0]!.priceCents, "month", "inr")).toBe(36_900);
    expect(localPrice(DEFAULT_CATALOG.plans[0]!.priceCents, "month", "brl")).toBe(3_100);
    expect(localPrice(DEFAULT_CATALOG.plans[0]!.priceCents, "month", "eur")).toBe(800);
  });

  it("uses whole units for currencies with no minor unit, as Polar and Stripe do", () => {
    expect(minorUnits("jpy")).toBe(1);
    expect(minorUnits("inr")).toBe(100);
    // No minor unit, but Stripe and Polar take it in hundredths, as they do the Ugandan shilling (Polar refused
    // 18000 for USh 18,000; in hundredths its biggest plan is too big, so it is left out).
    expect(minorUnits("isk")).toBe(100);
    expect(localPrice(DEFAULT_CATALOG.plans[0]!.priceCents, "month", "jpy")).toBe(1_500);
    expect(localPrice(DEFAULT_CATALOG.plans[0]!.priceCents, "month", "krw")).toBe(9_500);
  });

  it("rounds to clean amounts, never more than 6% off", () => {
    expect([8.33, 13.6, 99.4, 99.6, 121, 228, 374.2, 995, 1_449, 59_321, 141_000].map(cleanAmount)).toEqual([8, 14, 99, 99, 119, 229, 369, 1_000, 1_400, 59_000, 140_000]);
    let previous = 0;
    for (let x = 0.6; x < 3_000_000; x *= 1.013) {
      const c = cleanAmount(x);
      expect(c).toBeGreaterThanOrEqual(previous);
      if (x >= 10) expect(Math.abs(c - x) / x).toBeLessThanOrEqual(0.06);
      previous = c;
    }
  });

  it("keeps yearly at exactly 10 local months, so '2 months free' holds in every currency", () => {
    for (const p of DEFAULT_CATALOG.plans) {
      for (const c of PRICE_CURRENCIES) expect(localPrice(p.priceCents, "year", c)).toBe(localPrice(p.priceCents, "month", c) * 10);
    }
  });

  it("makes every bigger plan cost more, in every currency, and never less than half a dollar or more than the dollar price", () => {
    for (const interval of ["month", "year"] as const) {
      for (const c of PRICE_CURRENCIES) {
        const prices = DEFAULT_CATALOG.plans.map((p) => localPrice(p.priceCents, interval, c));
        for (let i = 1; i < prices.length; i++) expect(prices[i]!).toBeGreaterThan(prices[i - 1]!);
        DEFAULT_CATALOG.plans.forEach((p, i) => {
          const dollars = prices[i]! / minorUnits(c) / usdRate(c);
          expect(Number.isInteger(prices[i]! / minorUnits(c))).toBe(true);
          expect(dollars).toBeGreaterThan(0.5);
          expect(prices[i]!).toBeLessThanOrEqual(maxAmount(c));
          expect(dollars * 100).toBeLessThanOrEqual(p.priceCents[interval] * 1.06);
        });
      }
    }
  });

  it("lists one price per currency for a plan", () => {
    const prices = localPrices(DEFAULT_CATALOG.plans[0]!.priceCents, "month");
    expect(prices).toHaveLength(116);
    expect(prices[0]).toEqual({ currency: "usd", amount: 900 });
    expect(planLocalPrice(DEFAULT_CATALOG, "1m", "year", "inr")).toBe(localPrice(DEFAULT_CATALOG.plans[1]!.priceCents, "year", "inr"));
    expect(planLocalPrice(DEFAULT_CATALOG, "nope", "year", "inr")).toBeNull();
  });

  it("knows each country's currency, falling back to US dollars", () => {
    expect(currencyForCountry("IN")).toBe("inr");
    expect(currencyForCountry("de")).toBe("eur");
    expect(currencyForCountry("HR")).toBe("eur");
    expect(currencyForCountry("BG")).toBe("eur");
    expect(currencyForCountry("CW")).toBe("xcg");
    expect(currencyForCountry("JP")).toBe("jpy");
    expect(currencyForCountry("US")).toBe("usd");
    expect(currencyForCountry("EC")).toBe("usd");
    expect(currencyForCountry("RU")).toBe("usd");
    expect(currencyForCountry("CO")).toBe("usd");
    expect(currencyForCountry("XX")).toBe("usd");
    expect(currencyForCountry(null)).toBe("usd");
  });

  it("writes prices the usual way", () => {
    expect(formatLocalPrice(36_900, "inr")).toBe("₹369");
    expect(formatLocalPrice(1_500, "jpy")).toBe("¥1,500");
    expect(formatLocalPrice(800, "eur")).toBe("€8");
    expect(formatLocalPrice(900, "usd")).toBe("$9");
    expect(formatLocalPrice(1_300, "cad")).toBe("CA$13");
    expect(formatLocalPrice(950, "usd")).toBe("$9.50");
  });

  it("lets a buyer pick any currency that is not cheaper than their own country's", () => {
    expect(canPayIn("IN", "inr")).toBe(true);
    expect(canPayIn("IN", "usd")).toBe(true);
    expect(canPayIn("IN", "brl")).toBe(true);
    expect(canPayIn("US", "eur")).toBe(true);
    expect(canPayIn("US", "jpy")).toBe(true);
    expect(canPayIn("US", "inr")).toBe(false);
    expect(canPayIn("US", "pln")).toBe(false);
    expect(canPayIn("PL", "pln")).toBe(true);
    expect(canPayIn("PL", "brl")).toBe(false);
    expect(canPayIn(null, "inr")).toBe(false);
    // Colombia's own peso is left out, but Colombians keep Colombia's level.
    expect(countryPriceLevel("CO")).toBe("mid");
    expect(canPayIn("CO", "brl")).toBe(true);
    expect(canPayIn("CO", "inr")).toBe(false);
  });

  it("lists the choices with the buyer's own currency first, then US dollars", () => {
    const india = currencyChoices("IN");
    expect(india.slice(0, 3)).toEqual(["inr", "usd", "aed"]);
    expect(india).toHaveLength(116);
    const us = currencyChoices("US");
    expect(us[0]).toBe("usd");
    expect(us).toContain("eur");
    expect(us).not.toContain("inr");
    expect(us.every((c) => canPayIn("US", c))).toBe(true);
    expect(currencyChoices("CO")[0]).toBe("usd");
  });
});

describe("currencies per provider", () => {
  it("Dodo charges in 80 priced currencies plus dollars, all of them ones LogBeam prices in", () => {
    expect(DODO_CURRENCIES.size).toBe(81);
    for (const c of DODO_CURRENCIES) expect(POLAR_CURRENCIES.has(c), c).toBe(true);
  });

  it("charges a country in its own currency only when the provider can, else in dollars at the country's level", () => {
    expect(currencyForCountry("KE")).toBe("kes");
    expect(currencyForCountry("KE", DODO_CURRENCIES)).toBe("usd");
    expect(currencyForCountry("IN", DODO_CURRENCIES)).toBe("inr");
    expect(countryPriceLevel("KE")).toBe("low");
    expect(currencyChoices("KE", DODO_CURRENCIES).slice(0, 1)).toEqual(["usd"]);
    expect(currencyChoices("KE", DODO_CURRENCIES)).toContain("inr");
    expect(currencyChoices("KE", DODO_CURRENCIES).every((c) => DODO_CURRENCIES.has(c))).toBe(true);
  });
});
