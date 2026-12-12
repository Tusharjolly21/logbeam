import { describe, expect, it } from "vitest";
import { DEFAULT_CATALOG } from "./plans";
import { missingProducts, parseProductMap } from "./product-map";

describe("parseProductMap", () => {
  it("parses a valid list and names the variable in every error", () => {
    expect(parseProductMap('[{"productId":"p","planId":"1m","interval":"year"}]', "X_PRODUCTS")).toEqual([{ productId: "p", planId: "1m", interval: "year" }]);
    expect(() => parseProductMap("{}", "X_PRODUCTS")).toThrow("X_PRODUCTS must be a JSON array");
    expect(() => parseProductMap('[{"planId":"1m","interval":"year"}]', "X_PRODUCTS")).toThrow("X_PRODUCTS[0] needs productId");
    expect(() => parseProductMap('[{"productId":"p","planId":"1m","interval":"year"},{"productId":"q","planId":"1m","interval":"year"}]', "X_PRODUCTS")).toThrow("two products for 1m:year");
  });
});

describe("missingProducts", () => {
  it("lists every plan and interval without a product, in catalog order", () => {
    const all = DEFAULT_CATALOG.plans.flatMap((p) => (["month", "year"] as const).map((interval) => ({ productId: `${p.id}-${interval}`, planId: p.id, interval })));
    expect(missingProducts(DEFAULT_CATALOG, all)).toEqual([]);
    expect(missingProducts(DEFAULT_CATALOG, all.slice(3))).toEqual(["300k:month", "300k:year", "1m:month"]);
  });
});
